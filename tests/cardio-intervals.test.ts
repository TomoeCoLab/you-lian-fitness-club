import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkoutItem, Checkin, Exercise } from "../src/types.ts";
import { advanceIntervals, returnToInterval } from "../src/lib/intervals.ts";
import { startTimer, adjustTimer, remainingSeconds } from "../src/lib/timer.ts";
import { assistedMachine, loadLabel } from "../src/lib/equipment.ts";
import { completedExercises } from "../src/lib/recordDisplay.ts";
import { personalRecords } from "../src/lib/trainingStats.ts";
import { treadmillSummary } from "../src/lib/cardio.ts";
import { parseCheckinInput } from "../worker/checkins.ts";
import { checkinMessage, exerciseLines, sendCheckinWebhook } from "../worker/discord.ts";

const items: WorkoutItem[] = [2, 5, 8, 10, 7, 0].map((slope, i) => ({
  exerciseName: "跑步機", exerciseId: "treadmill", tracking: "time", bodyPart: "腿",
  instanceId: "item" + i, templateId: "plan", restSeconds: 0,
  phase: !i ? "warmup" : i < 5 ? "main" : "cooldown",
  note: "坡度" + slope + "%，速度" + (i === 5 ? "3.5" : "4.0") + " km/h。若需扶手借力請降至8%。",
  sessionNote: "不要公開的備註",
  entries: [{ id: "e" + i, durationSeconds: i === 3 ? 600 : 300, weight: null, reps: null, completed: false }],
}));
const timer = startTimer(items[0].entries[0], "work", 300, 0)!;
const session = (exercises: Exercise[]) => ({
  id: "test", date: "2026-12-31", mode: "detailed", exercises, note: null, workoutType: "分段", durationMinutes: 35,
  user: { id: "u", displayName: "Tester", avatarUrl: null, username: "test" },
} as Checkin);

test("deadline reconciliation catches up once across work, rest and same-item sets, without starting unrelated movements", () => {
  const plan = [{ ...items[0], restSeconds: 30, entries: [...items[0].entries, ...items[1].entries] },
    ...items.slice(2), { ...items[0], templateId: "other", entries: [{ ...items[0].entries[0], id: "outside" }] }];
  assert.equal(advanceIntervals(plan, timer, true, 299999), null);
  assert.equal(advanceIntervals(plan, timer, false, 300000), null);
  assert.equal(advanceIntervals(plan, adjustTimer(timer, "toggle", 250000), true, 900000), null);
  const rest = advanceIntervals(plan, timer, true, 305000)!;
  assert.equal(rest.timer?.kind, "rest");
  assert.equal(remainingSeconds(rest.timer!, 305000), 25);
  const next = advanceIntervals(rest.items, rest.timer!, true, 337000)!;
  assert.equal(next.timer?.entryId, "e1");
  assert.equal(remainingSeconds(next.timer!, 337000), 293);
  const resumed = advanceIntervals(plan, timer, true, 1000000)!;
  assert.equal(resumed.timer?.entryId, "e3");
  assert.equal(remainingSeconds(resumed.timer!, 1000000), 560);
  assert.equal(resumed.focus, "item3");
  assert.equal(advanceIntervals(resumed.items, timer, true, 1000000), null);
  const end = advanceIntervals(plan, timer, true, 9999999)!;
  assert.equal(end.timer, null);
  assert.equal(end.focus, "item5");
  assert.equal(end.items.at(-1)!.entries[0].completed, false);
  assert.equal(items[0].entries[0].completed, false);
});

test("early finish records only work, preserves the prescription and restores the remaining clock", () => {
  assert.equal(advanceIntervals(items, timer, true, 200, true), null);
  const moved = advanceIntervals(items, timer, true, 60500, true)!;
  assert.equal(moved.timer?.deadline, 360500);
  const draft = moved.items[0], set = draft.entries[0];
  assert.equal(set.durationSeconds, 300);
  assert.equal(set.actualSeconds, 60);
  const saved = completedExercises(moved.items);
  assert.equal(saved[0].entries![0].durationSeconds, 60);
  assert.equal(saved[0].entries![0].plannedSeconds, 300);
  assert.match(treadmillSummary(saved), /0.07 km/);
  assert.deepEqual(parseCheckinInput(session(saved))?.exercises[0].entries, saved[0].entries);
  const undo = returnToInterval(moved.items, draft, set, 70000);
  assert.equal(undo.items[0].entries[0].completed, false);
  assert.equal(remainingSeconds(undo.timer!, 70000), 240);
  assert.equal(advanceIntervals(items, timer, false, 310000, true)?.timer, null);
});

test("ending a distance interval early does not publish the target as a result or a personal best", () => {
  for (const recording of ["rower", "bike", "elliptical", "distance"] as const) {
    const plan = [{ ...items[0], note: "", exerciseId: recording, exerciseName: recording,
      entries: [{ ...items[0].entries[0], recording, distanceMeters: 500 }] }];
    const early = advanceIntervals(plan, timer, true, 30000, true)!;
    const completed = completedExercises(early.items);
    assert.equal(completed[0].entries![0].distanceMeters, undefined);
    assert.equal(completed[0].entries![0].durationSeconds, 30);
    assert.equal(personalRecords([session(completed)]).groups[0].farthest, undefined);
    assert.doesNotMatch(exerciseLines(completed).join(" "), /配速|距離 500/);
    const back = returnToInterval(early.items, early.items[0], early.items[0].entries[0], 31000);
    const finished = advanceIntervals(back.items, back.timer!, true, 301000)!;
    assert.equal(completedExercises(finished.items)[0].entries![0].distanceMeters, 500);
  }
});

test("all six legacy segments reach Discord in order, with structured edits taking priority over notes", () => {
  const done = advanceIntervals(items, timer, true, 2100000)!;
  const logged = completedExercises(done.items);
  assert.equal(treadmillSummary(logged), "估算 2.29 km · 爬升 140 m · 配速 15:16 /km");
  const message = checkinMessage(session(logged));
  assert.equal(message.attachment, null);
  const details = JSON.stringify(message.payload);
  assert.match(details, /6 段 · 35 分鐘/);
  assert.match(details, /第 4 段  10 分鐘 · 坡度 10% · 速度 4.0 km\/h/);
  assert.match(details, /第 6 段  5 分鐘 · 坡度 0% · 速度 3.5 km\/h/);
  assert.doesNotMatch(details, /扶手|不要公開/);
  assert.deepEqual(message.payload.allowed_mentions.parse, []);
  const correction = logged[0].entries![0];
  correction.inclinePercent = 0;
  assert.match(exerciseLines(logged)[1], /坡度 0% · 速度 4.0/);
  assert.equal(correction.speedKmh, undefined);
  assert.equal(treadmillSummary([{ ...logged[0], note: "速度第 5 級" }]), "");
});

test("oversized workouts use one complete UTF-8 attachment rather than dropping sets or sending duplicate notifications", async () => {
  const completed = completedExercises(advanceIntervals(items, timer, true, 2100000)!.items);
  const many = Array.from({ length: 20 }, (_, i) => ({
    ...completed[0], name: "跑步機" + i, entries: Array.from({ length: 100 }, () => completed[0].entries![0]),
  }));
  const outbound = session(many);
  const { payload, attachment } = checkinMessage(outbound);
  assert(attachment?.includes("第 2000 段") || attachment?.includes("跑步機19"));
  assert.equal(attachment!.match(/速度 4.0/g)?.length, 2000);
  assert(payload.embeds[0].fields.every(f => f.value.length <= 1024));
  const original = fetch;
  try {
    globalThis.fetch = async (_, options) => {
      assert(options?.body instanceof FormData);
      assert.equal(await (options.body.get("files[0]") as Blob).text(), attachment);
      assert.equal(JSON.parse(String(options.body.get("payload_json"))).embeds.length, 1);
      return new Response(null, { status: 204 });
    };
    await sendCheckinWebhook({ DISCORD_WEBHOOK_URL: "https://invalid.invalid/" } as Env, outbound);
  } finally { globalThis.fetch = original; }
});

test("counterweight assistance uses positive inputs, distinguishes blanks and excludes regular resistance machines", () => {
  assert.equal(loadLabel({ weight: 30 }, "assisted-pull-up"), "輔助 −30 kg");
  assert.equal(loadLabel({ weight: 0 }, "assisted-pull-up"), "無輔助 0 kg");
  assert.equal(loadLabel({ weight: null }, "assisted-pull-up"), "輔助未填");
  assert.equal(loadLabel({ weight: 8, recording: "added" }, "assisted-pull-up"), "加重 +8 kg");
  for (const name of ["器械式引體向上", "雙槓輔助撐體", "輔助反手引體", "Assisted dip", "Gravitron"]) assert(assistedMachine("custom", name));
  for (const name of ["彈力帶輔助引體向上", "無輔助引體", "史密斯機", "坐姿雙槓下壓機", "高位下拉機", "腿推機"]) assert(!assistedMachine("custom", name));
});
