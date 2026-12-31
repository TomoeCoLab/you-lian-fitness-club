import { test } from "node:test";
import { createTemplate, updateTemplate, listTemplates, parseTemplateInput } from "../worker/templates.ts";
import { sendCheckinWebhook } from "../worker/discord.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { saveCheckin, getProgressOverview, findSubmission, parseCheckinInput, SubmissionConflict } from "../worker/checkins.ts";
import { deliverNotification, retryNotifications } from "../worker/notifications.ts";
import { createCustomExercise, listCustomExercises } from '../worker/custom-exercises.ts';

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  const prepare = (sql: string) => {
    let values: any[] = [];
    const query = {
      bind(...args: any[]) { values = args; return query; },
      async first() { return sqlite.prepare(sql).get(...values) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...values), success: true }; },
      async run() { const result = sqlite.prepare(sql).run(...values); return { success: true, meta: { changes: Number(result.changes) } }; },
    };
    return query;
  };
  const db = { prepare, async batch(statements: ReturnType<typeof prepare>[]) {
    sqlite.exec("BEGIN");
    try { const results = []; for (const statement of statements) results.push(await statement.run()); sqlite.exec("COMMIT"); return results; }
    catch (error) { sqlite.exec("ROLLBACK"); throw error; }
  } };
  sqlite.exec("INSERT INTO users(discord_id, username, guild_verified_at) VALUES ('a', 'test-a', CURRENT_TIMESTAMP), ('b', 'test-b', CURRENT_TIMESTAMP)");
  return { sqlite, env: { DB: db, DISCORD_WEBHOOK_URL: "mock-only" } as any };
}
const user = { id: "a", username: "test-a", displayName: "Test", avatarUrl: null, demo: true };
test('shared custom pool preserves legacy IDs and reuses new movements across users', async () => {
  const {env,sqlite} = database();
  sqlite.exec("INSERT INTO custom_exercises(id,user_id,name,body_part,tracking) VALUES ('legacy-id','a','舊動作','腿','reps')");
  assert.equal((await listCustomExercises(env,'b'))[0].id, 'legacy-id');
  const legacy = await createCustomExercise(env,'b',{name:'舊動作',bodyPart:'腿',tracking:'reps',restSeconds:30});
  assert.equal(legacy.id,'legacy-id');
  const input = {name:'新動作',bodyPart:'核心' as const,tracking:'time' as const,restSeconds:30};
  const a = await createCustomExercise(env,'a',input);
  const b = await createCustomExercise(env,'b',{...input,restSeconds:90});
  assert.equal(a.id,b.id);
  assert.equal((await listCustomExercises(env,'a')).length,2);
  sqlite.close();
});
const input = { date: "2026-09-20", mode: "detailed" as const, workoutType: "測試", durationMinutes: 10, note: null, exercises: [{ name: "踏步", phase: "warmup" as const, note: "左右合計", sessionNote: "今天先用小幅度", sets: 1, weight: 0, reps: 1, entries: [{ id: "set-1", weight: null, reps: null, durationSeconds: 30, completed: true }] }] };
test("idempotency creates exactly one check-in and outbox row; key is owner-scoped", async () => {
  const { env, sqlite } = database();
  const first = await saveCheckin(env, user, input, null, { id: "request", hash: "one" });
  const retry = await saveCheckin(env, user, input, null, { id: "request", hash: "one" });
  assert.equal(first.created, true); assert.equal(retry.created, false); assert.equal(first.record.id, retry.record.id);
  assert.equal((sqlite.prepare("SELECT COUNT(*) AS n FROM notification_outbox").get() as any).n, 1);
  await assert.rejects(() => saveCheckin(env, user, input, null, { id: "request", hash: "changed" }), SubmissionConflict);
  assert.equal(await findSubmission(env, "b", "request"), null);
  assert.equal(first.record.exercises[0].phase, "warmup");
  assert.equal(first.record.exercises[0].sessionNote, "今天先用小幅度");
  sqlite.close();
});
test("historical totals include more than 120 sessions and count dates only once", async () => {
  const { env, sqlite } = database();
  for (let n = 0; n < 125; n++) await saveCheckin(env, user, input, null, { id: String(n), hash: String(n) });
  const result = await getProgressOverview(env, "a", "2026-09-20");
  assert.deepEqual(result.recent.weeks[3], { start: "2026-09-14", end: "2026-09-20", days: 1, sessions: 125, minutes: 1250, sets: 125 });
  assert.equal(result.recent.movements[0].weeks[3].seconds, 3750);
  assert.equal((await getProgressOverview(env, "b", "2026-09-20")).recent.movements.length, 0);
  assert.equal(result.sessionCount, 125); assert.equal(result.trainingDays, 1); assert.equal(result.totalSets, 125); assert.equal(result.totalMinutes, 1250);
  assert.equal((await getProgressOverview(env, "b")).sessionCount, 0);
  sqlite.close();
});
test("server rejects invalid dates, set values, phases and excessive counts", () => {
  assert(parseCheckinInput(input));
  assert.equal(parseCheckinInput({ ...input, date: "2026-02-30" }), null);
  assert.equal(parseCheckinInput({ ...input, exercises: [{ ...input.exercises[0], phase: "bad" }] }), null);
  assert.equal(parseCheckinInput({ ...input, exercises: [{ ...input.exercises[0], entries: [{ ...input.exercises[0].entries[0], durationSeconds: -1 }] }] }), null);
  assert.equal(parseCheckinInput({ ...input, exercises: [{ ...input.exercises[0], sessionNote: "備註".repeat(101) }] }), null);
  assert.equal(parseCheckinInput({ ...input, exercises: Array(21).fill(input.exercises[0]) }), null);
});
test("Discord outbox retries failed delivery and never resends a sent row", async () => {
  const { env, sqlite } = database();
  const original = globalThis.fetch;
  let calls = 0;
  try {
    const saved = await saveCheckin(env, user, input, null, { id: "outbox", hash: "outbox" });
    globalThis.fetch = async () => { calls++; return new Response("mock failure", { status: 503 }); };
    await deliverNotification(env, saved.record.id);
    const failed = sqlite.prepare("SELECT state, attempts, next_attempt FROM notification_outbox").get() as any;
    assert.equal(failed.state, "pending"); assert.equal(failed.attempts, 1); assert(failed.next_attempt > Date.now());
    await deliverNotification(env, saved.record.id); assert.equal(calls, 1);
    sqlite.exec("UPDATE notification_outbox SET next_attempt = 0");
    globalThis.fetch = async () => { calls++; return new Response(null, { status: 204 }); };
    await retryNotifications(env);
    assert.equal((sqlite.prepare("SELECT state FROM notification_outbox").get() as any).state, "sent");
    await retryNotifications(env); assert.equal(calls, 2);
  } finally { globalThis.fetch = original; sqlite.close(); }
});
test("Discord retry limit ends in a visible failed state", async () => {
  const { env, sqlite } = database(); const original = globalThis.fetch;
  try {
    const saved = await saveCheckin(env, user, input, null, { id: "exhausted", hash: "exhausted" });
    sqlite.exec("UPDATE notification_outbox SET attempts = 4");
    globalThis.fetch = async () => { throw new Error("mock timeout with private details"); };
    await deliverNotification(env, saved.record.id);
    const row = sqlite.prepare("SELECT state, attempts, last_error FROM notification_outbox").get() as any;
    assert.equal(row.state, "failed"); assert.equal(row.attempts, 5); assert(!row.last_error.includes("private"));
  } finally { globalThis.fetch = original; sqlite.close(); }
});

test("template updates preserve per-set fields and reject other users and stale versions", async () => {
  const { env, sqlite } = database();
  try {
    const dose = { weight: null, reps: null, durationSeconds: 300, inclinePercent: 0, speedKmh: 3.5 };
    const row = { exerciseId: "custom-id", exerciseName: "跑步機", bodyPart: "腿", tracking: "time",
      sets: 1, restSeconds: 0, ...dose, entries: [dose] };
    const parsed = parseTemplateInput({ name: "有氧", items: [row, { ...row, entries: [{ ...dose, inclinePercent: 8 }] }] });
    assert(parsed);
    const original = await createTemplate(env, user.id, parsed);
    const changed = { ...parsed, name: "調整強度", items: [...parsed.items].reverse() };
    assert.equal(await updateTemplate(env, "b", original.id, original.updatedAt, changed), null);
    const saved = await updateTemplate(env, user.id, original.id, original.updatedAt, changed);
    assert(saved);
    assert.equal(saved.createdAt, original.createdAt);
    assert.notEqual(saved.updatedAt, original.updatedAt);
    assert.equal(await updateTemplate(env, user.id, original.id, original.updatedAt, parsed), null);
    assert.deepEqual(await listTemplates(env, user.id), [saved]);
    assert.deepEqual(saved.items.map(item => item.entries?.[0]?.inclinePercent), [8, 0]);
    assert.deepEqual(await listTemplates(env, "b"), []);
    assert.equal(parseTemplateInput({ name: "錯誤速度", items: [{ ...row, entries: [{ ...dose, speedKmh: -3 }] }] }), null);
  } finally { sqlite.close(); }
});

test("check-in and notification preserve per-set null weights, duration, slope and speed", async () => {
  const { env, sqlite } = database();
  const original = globalThis.fetch;
  try {
    const cardio = { ...input.exercises[0], weight: null, entries: [
      { ...input.exercises[0].entries[0], speedKmh: 4, inclinePercent: 5 },
    ] };
    const strength = { name: "啞鈴胸推", exerciseId: "dumbbell-chest-press", sets: 2, reps: 10, weight: null, entries: [
      { id: "a", completed: true, reps: 8, weight: 12.5, durationSeconds: null },
      { id: "b", completed: true, reps: 10, weight: null, durationSeconds: null },
    ] };
    const parsed = parseCheckinInput({ ...input, exercises: [cardio, strength] });
    assert(parsed);
    assert.equal(parseCheckinInput({ ...input, exercises: [{ ...strength,
      entries: strength.entries.map(e => ({ ...e, speedKmh: 2 })) }] }), null);
    const result = await saveCheckin(env, user, parsed, null, { id: "mixed", hash: "mixed" });
    assert.deepEqual(result.record.exercises, [cardio, strength]);
    let payload = "";
    globalThis.fetch = async (_, options) => {
      payload = String(options?.body);
      return new Response(null, { status: 204 });
    };
    await sendCheckinWebhook(env, result.record);
    assert.match(payload, /12.5 kg × 8 次 \/ 重量未填 × 10 次/);
    assert.match(payload, /坡度 5% · 速度 4.0 km\/h/);
    assert.doesNotMatch(payload, /自重/);
  } finally { globalThis.fetch = original; sqlite.close(); }
});

test("lifetime records include older pages, retain new fields, and never cross owners", async () => {
  const { env, sqlite } = database();
  const id = "77f1adf4-165c-47b7-8e8a-93e8f5b26009";
  const plan = (weight: number, date: string) => ({
    ...input, date, exercises: [{ name: "啞鈴胸推", exerciseId: "dumbbell-chest-press", weight, reps: 10, sets: 1,
      entries: [{ id: "a", completed: true, reps: 10, durationSeconds: null, weight, basis: "perHand", machineId: id }] }],
  });
  try {
    const initial = parseCheckinInput(plan(35, "2025-09-01"));
    assert(initial);
    await saveCheckin(env, user, initial, null, { id: "early", hash: "early" });
    const later = parseCheckinInput(plan(10, "2026-09-18"))!;
    for (let i = 0; i < 128; i++) await saveCheckin(env, user, later, null, { id: String(i), hash: String(i) });
    await saveCheckin(env, { ...user, id: "b" }, parseCheckinInput(plan(50, "2026-09-19"))!, null, { id: "other", hash: "other" });
    const overview = await getProgressOverview(env, user.id, "2026-09-20");
    assert.equal(overview.sessionCount, 129);
    assert.equal(overview.trainingDays, 2);
    assert.equal(overview.records.groups.length, 1);
    const group = overview.records.groups[0];
    assert.equal(group.machineId, id);
    assert.equal(group.load?.value, 35);
    assert.equal(group.load?.date, "2025-09-01");
    assert.equal(group.maxVolume?.value, 700);
    assert.equal(group.recent.length, 12);
    assert.equal(overview.records.volumeKg, 26300);
    assert.equal(overview.recent.movements[0].weeks[3].peak?.kg, 10);
    assert.equal((await getProgressOverview(env, "b", "2026-09-20")).records.groups[0].load?.value, 50);
  } finally { sqlite.close(); }
});
