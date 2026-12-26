import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkoutDraft, WorkoutItem, WorkoutTemplate, ExerciseSetEntry } from "../src/types.ts";
import { parseAiWorkout } from "../src/lib/aiWorkout.ts";
import { validBackupExercise, validBackupTemplate, validBackupWorkout } from "../src/lib/backupValidation.ts";
import { displayMetrics, metricsFromNote, metricsLabel, planDescription } from "../src/lib/cardio.ts";
import { fourWeeks, startOfReport } from "../src/lib/fourWeeks.ts";
import { programForDay } from "../src/lib/programPreferences.ts";
import { completedExercises, describeExercise, describeSet } from "../src/lib/recordDisplay.ts";
import { substituteMovement, substitutionChoices } from "../src/lib/substitution.ts";
import { startTimer, remainingSeconds, timerOwner, adjustTimer } from "../src/lib/timer.ts";
import { addTemplate, matchTemplateItems, templateItems } from "../src/lib/workoutPlan.ts";
import { parseTemplateInput } from "../worker/templates.ts";

const set = (id: string, weight: number | null, reps: number, completed = true): ExerciseSetEntry =>
  ({ id, weight, reps, durationSeconds: null, completed });
const press: WorkoutItem = {
  instanceId: "press-1", phase: "main", exerciseId: "dumbbell-chest-press", exerciseName: "啞鈴胸推",
  bodyPart: "胸", tracking: "reps", restSeconds: 75,
  entries: [set("a", 12.5, 8), set("b", null, 10), set("c", 25, 12, false)],
};
const empty: WorkoutDraft = {
  items: [], workoutDate: "2026-12-26", startedAt: "2026-12-26T02:00:00Z", updatedAt: "2026-12-26T02:00:00Z",
};
const saved: WorkoutTemplate = {
  name: "肌力", id: "my-program", createdAt: empty.startedAt, updatedAt: empty.startedAt,
  items: templateItems({ ...empty, items: [press] }),
};
test("completed sets retain blanks, explicit zero, bodyweight, and mixed load totals", () => {
  const [exercise] = completedExercises([press]);
  assert.equal(exercise.weight, null);
  assert.equal(exercise.sets, 2);
  assert.equal(describeExercise(exercise), "2 組 · 共 18 次");
  assert.equal(describeSet(exercise.entries![0], press.exerciseId), "12.5 kg × 8 次");
  assert.equal(describeSet(exercise.entries![1], press.exerciseId), "重量未填 × 10 次");
  assert.equal(describeSet(set("x", 0, 5), "chair-sit-to-stand"), "0 kg × 5 次");
  assert.equal(describeSet(set("x", null, 5), "chair-sit-to-stand"), "自重 × 5 次");
  assert.equal(describeSet(set("x", null, 5), "user-defined"), "重量未填 × 5 次");
  assert.equal(describeExercise({ ...exercise, entries: [set("x", 12.5, 8), set("y", 12.5, 8)] }), "2 組 · 12.5 kg × 8 次");
  assert.equal(describeExercise({ ...exercise, entries: undefined }), "2 組 · 重量未填 × 10 次");
  assert(validBackupExercise(exercise));
});

test("a countdown follows its exact set across reloads and changing it never changes the preset", () => {
  const entry = press.entries[0];
  assert.equal(startTimer(entry, "rest", 0), null);
  const rest = startTimer(entry, "rest", 75, 1000)!;
  assert.equal(remainingSeconds(rest, 5001), 71);
  const paused = adjustTimer(rest, "toggle", 5001);
  const extended = adjustTimer(paused, "extend", 99001);
  assert.equal(remainingSeconds(extended, 99001), 86);
  const resumed = adjustTimer(extended, "toggle", 99001);
  assert.equal(remainingSeconds(JSON.parse(JSON.stringify(resumed)), 100001), 85);
  assert.equal(remainingSeconds(adjustTimer(resumed, "extend", 100001), 100001), 100);
  assert.equal(remainingSeconds(resumed, 200000), 0);
  assert.equal(adjustTimer(resumed, "toggle", 200000), resumed);
  assert.equal(remainingSeconds(adjustTimer(resumed, "extend", 200000), 200000), 15);
  assert.equal(press.restSeconds, 75);
  assert.equal(timerOwner(rest, [press]), press);
  assert.equal(timerOwner(rest, [{ ...press, entries: press.entries.slice(1) }]), undefined);
  assert.equal(timerOwner(rest, [{ ...press, entries: [{ ...entry, completed: false }] }]), undefined);
});

test("timed intervals only accept numeric cardio fields and never silently adopt a note", () => {
  const note = "15–25分鐘｜坡度１０％，速度4.0 km/h。若需扶手借力，降至8%。";
  assert.deepEqual(metricsFromNote(note), { inclinePercent: 10, speedKmh: 4 });
  assert.deepEqual(metricsFromNote("收操，請留意心率 80%。"), {});
  assert.equal(metricsLabel(metricsFromNote("坡度0%，時速3.5 公里/小時。")), "坡度 0% · 速度 3.5 km/h");
  assert.deepEqual(displayMetrics({ inclinePercent: 0, speedKmh: 3.5 }, note), { inclinePercent: 0, speedKmh: 3.5 });
  const payload = (entry: object) => JSON.stringify({
    format: "you-lian-workout", version: 1, name: "坡度",
    items: [{ custom: { name: "跑步機", tracking: "time", bodyPart: "腿" }, note, restSeconds: 0, phase: "main",
      sets: [{ durationSeconds: 600 }, { durationSeconds: 300, ...entry }] }],
  });
  const { items } = parseAiWorkout(payload({ inclinePercent: 0, speedKmh: 3.5 }), []);
  assert.equal(items[0].entries[0].inclinePercent, undefined);
  assert.equal(items[0].entries[1].inclinePercent, 0);
  const template = { ...saved, items: templateItems({ ...empty, items }) };
  assert.equal(planDescription(template.items), "跑步機 · 2 段 · 15 分鐘");
  const parsed = parseTemplateInput(template);
  assert(parsed && validBackupTemplate(template));
  const restored = addTemplate(empty, { ...saved, items: parsed.items });
  assert.equal(restored[0].entries[0].speedKmh, undefined);
  assert.equal(restored[0].entries[1].speedKmh, 3.5);
  assert.equal(restored[0].note, note);
  assert(validBackupWorkout({ ...empty, items: restored }));
  const entry = restored[0].entries[1];
  const timer = startTimer(entry, "work", 300)!;
  assert.equal(timerOwner(timer, restored), restored[0]);
  entry.completed = true;
  assert.equal(timerOwner(timer, restored), undefined);
  assert.equal(describeSet(entry), "5 分鐘 · 坡度 0% · 速度 3.5 km/h");
  assert.throws(() => parseAiWorkout(payload({ inclinePercent: 101 }), []));
  assert.throws(() => parseAiWorkout(payload({ speedKmh: "4" }), []));
  assert.throws(() => parseAiWorkout(payload({ speedKmh: -1 }), []));
  assert.equal(parseTemplateInput({ ...saved, items: saved.items.map(item => ({
    ...item, entries: item.entries!.map(set => ({ ...set, speedKmh: 4 })),
  })) }), null);
});

test("same movement with no notes matches the remaining exact dose before a replacement is considered", () => {
  const template = { ...saved, items: [6, 9, 6, 12].map(reps => ({
    ...saved.items[0], sets: 1, reps, entries: [{ weight: null, reps, durationSeconds: null }],
  })) };
  const original = addTemplate(empty, template);
  const kept = original[1];
  kept.entries[0].completed = true;
  const partial = { ...empty, items: [kept] };
  assert.deepEqual(matchTemplateItems(partial, template).map(m => !!m.existing), [false, true, false, false]);
  const restored = addTemplate(partial, template);
  assert.deepEqual(restored.map(item => item.entries[0].reps), [6, 9, 6, 12]);
  assert.equal(restored[1], kept);
  assert.deepEqual(addTemplate({ ...empty, items: restored }, template), restored);
  assert.equal(new Set(restored.map(item => item.entries[0].id)).size, 4);
});

test("the Taipei weekday chooses its scheduled plan before the latest valid plan", () => {
  const sunday = { ...saved, id: "sun" };
  const recent = { ...saved, id: "last" };
  const plans = [sunday, recent, saved];
  const prefs = { favorites: [], week: [saved.id, "", "", "", "", "", sunday.id], recent: ["deleted", recent.id] };
  assert.equal(programForDay("2026-12-27", prefs, plans)?.template, sunday);
  assert.equal(programForDay("2026-12-28", prefs, plans)?.template, saved);
  assert.equal(programForDay("2026-12-29", prefs, plans)?.template, recent);
  assert.equal(programForDay("2026-12-27", prefs, [recent])?.template, recent);
  assert.equal(programForDay("2026-12-27", prefs, []), null);
});

test("replacement keeps position and completed sets, makes fresh sets without carrying equipment loads", () => {
  const choices = substitutionChoices(press);
  assert(choices.every(option => option.exercise.tracking === press.tracking && option.exercise.id !== press.exerciseId));
  const machine = choices.find(c => c.exercise.id === "machine-chest-press")!;
  assert(machine.similar);
  const neighbor = { ...press, instanceId: "other" };
  const { items, targetKey } = substituteMovement([press, neighbor], "press-1", machine.exercise, null);
  assert.equal(items.length, 3);
  assert.deepEqual(items[0].entries, press.entries.slice(0, 2));
  assert.equal(items[1].entries.length, 1);
  assert.equal(items[1].entries[0].weight, null);
  assert.equal(items[1].entries[0].completed, false);
  assert.equal(items[1].instanceId, targetKey);
  assert.equal(items[2], neighbor);
  const allPending = { ...press, entries: press.entries.map(e => ({ ...e, completed: false })) };
  const swapped = substituteMovement([allPending, neighbor], "press-1", machine.exercise, 7.5);
  assert.deepEqual(swapped.items[0].entries.map(e => e.weight), [7.5, 7.5, 7.5]);
  assert.equal(swapped.items[1], neighbor);
  assert.throws(() => substituteMovement([press], "press-1", machine.exercise, -1));
  assert.throws(() => substituteMovement(Array(20).fill(press), "press-1", machine.exercise, 10));
  assert.equal(press.entries[2].weight, 25);
});

test("four-week report counts distinct dates, same-set peaks, assistance and separate timed work", () => {
  const today = "2027-01-03";
  assert.equal(startOfReport(today), "2026-12-07");
  const [exercise] = completedExercises([press]);
  const [assisted] = completedExercises([{ ...press, exerciseName: "輔助引體向上", exerciseId: "assisted-pull-up",
    entries: [set("a", 40, 10), set("b", 30, 6), set("c", null, 12)] }]);
  const [timed] = completedExercises([{ ...press, exerciseId: "custom", exerciseName: "跑步機", tracking: "time",
    entries: [300, 600].map((durationSeconds, i) => ({ ...set("t" + i, null, 1), reps: null, durationSeconds })) }]);
  const sessions = ["2026-12-06", "2026-12-07", "2026-12-14", "2026-12-27", today, today, "2027-01-04"]
    .map(date => ({ date, durationMinutes: 30, exercises: [exercise, timed, assisted] }));
  const report = fourWeeks(sessions, today);
  assert.deepEqual(report.weeks.map(w => w.days), [1, 1, 1, 1]);
  assert.deepEqual(report.weeks.map(w => w.sessions), [1, 1, 1, 2]);
  assert.equal(report.weeks[3].minutes, 60);
  assert.equal(report.weeks[3].sets, 14);
  assert.deepEqual(report.movements.find(m => m.assisted)?.weeks[3].peak, { kg: 30, reps: 6 });
  assert.deepEqual(report.movements.find(m => m.name === press.exerciseName)?.weeks[3].peak, { kg: 12.5, reps: 8 });
  assert.equal(report.movements.find(m => m.timed)?.weeks[3].seconds, 1800);
  assert.equal(report.movements.find(m => m.timed)?.weeks[3].peak, null);
});

test("two distinct plans can add the same treadmill without dropping a different interval", () => {
  const timedPlan = (id: string, note: string, seconds: number): WorkoutTemplate => ({
    ...saved, id, name: id, items: [{
      ...saved.items[0], exerciseName: "跑步機", exerciseId: "treadmill", bodyPart: "腿",
      sets: 1, tracking: "time", durationSeconds: seconds, weight: null, reps: null, note,
      entries: [{ weight: null, reps: null, durationSeconds: seconds }],
    }],
  });
  const first = timedPlan("gentle", "坡度 2%", 300);
  const second = timedPlan("steep", "坡度 8%", 600);
  const [done] = addTemplate(empty, first);
  done.entries[0].completed = true;
  const joined = addTemplate({ ...empty, items: [done] }, second);
  assert.deepEqual(joined.map(item => item.note), ["坡度 2%", "坡度 8%"]);
  assert.equal(joined[0], done);
  joined[1].entries[0].durationSeconds = 500;
  assert.deepEqual(addTemplate({ ...empty, items: joined }, { ...second, name: "已改名" }), joined);
});

test("reject malformed backup contents and stale or invalid timer states before restoring", () => {
  assert(validBackupTemplate(saved));
  assert(!validBackupTemplate({ ...saved, updatedAt: undefined }));
  assert(!validBackupTemplate({ ...saved, items: [{ ...saved.items[0], note: {} }] }));
  assert(!validBackupTemplate({ ...saved, items: [] }));
  assert(!validBackupWorkout({ ...empty, items: [{ ...press, entries: [] }] }));
  assert(!validBackupWorkout({ ...empty, items: [{ ...press, templateName: 1 }] }));
  assert(!validBackupWorkout({ ...empty, items: [{ ...press, entries: [set("a", 0, 6), set("a", 0, 6)] }] }));
  assert(validBackupWorkout({ ...empty, items: [press] }));
  const timer = startTimer(press.entries[0], "rest", 45)!;
  assert.equal(timerOwner({ ...timer, pausedRemaining: -1 }, [press]), undefined);
  assert.equal(timerOwner({ ...timer, seconds: Infinity }, [press]), undefined);
  assert.equal(timerOwner({ ...timer, kind: "wrong" as "rest" }, [press]), undefined);
});
