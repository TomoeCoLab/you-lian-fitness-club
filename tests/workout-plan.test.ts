import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAiWorkout } from "../src/lib/aiWorkout.ts";
import { addTemplate, remainingWorkout, templateItems } from "../src/lib/workoutPlan.ts";
import { parseTemplateInput } from "../worker/templates.ts";
import type { WorkoutDraft, WorkoutTemplate } from "../src/types.ts";
const empty: WorkoutDraft = { workoutDate: "2026-09-20", startedAt: "2026-09-20T00:00:00Z", updatedAt: "2026-09-20T00:00:00Z", items: [] };
const main: WorkoutTemplate = { id: "main", name: "主課表", kind: "main", createdAt: "", updatedAt: "", items: [{ exerciseId: "march", exerciseName: "踏步", bodyPart: "腿", tracking: "time", restSeconds: 15, sets: 1, weight: null, reps: null, durationSeconds: 60, note: "左右合計" }] };
test("warm-up is inserted before main without losing separate doses or notes", () => {
  const workout = { ...empty, items: addTemplate(empty, main) };
  const warmup = { ...main, id: "warm", kind: "warmup" as const, items: main.items.map(i => ({ ...i, durationSeconds: 90 })) };
  const items = addTemplate(workout, warmup);
  assert.deepEqual(items.map(i => i.phase), ["warmup", "main"]);
  assert.deepEqual(items.map(i => i.entries[0].durationSeconds), [90, 60]);
  assert.equal(items[0].note, "左右合計");
  assert.equal(addTemplate({ ...empty, items }, warmup).length, 2);
});
test("custom template keeps each set and server accepts the same shape", () => {
  const workout = { ...empty, items: addTemplate(empty, main) };
  workout.items[0].entries.push({ ...workout.items[0].entries[0], id: "b", durationSeconds: 35 });
  const items = templateItems(workout);
  const parsed = parseTemplateInput({ name: "自訂", items });
  assert(parsed);
  assert.deepEqual(parsed.items[0].entries?.map(e => e.durationSeconds), [60, 35]);
  assert.deepEqual(addTemplate(empty, { ...main, items: parsed.items })[0].entries.map(e => e.durationSeconds), [60, 35]);
});
test("last completed movement sets prefill matching phase and leave the current workout untouched", () => {
  const history = [{ date: "2026-09-19", createdAt: "2026-09-19T18:00:00Z", exercises: [{
    exerciseId: "march", name: "踏步", phase: "main" as const, sets: 2, weight: 0, reps: 1,
    entries: [
      { id: "old-1", weight: 1, reps: null, durationSeconds: 42, completed: true },
      { id: "old-2", weight: null, reps: null, durationSeconds: 55, completed: true },
      { id: "unfinished", weight: null, reps: null, durationSeconds: 90, completed: false },
    ],
  }] }] as any;
  const withHistory = addTemplate(empty, main, history);
  assert.deepEqual(withHistory[0].entries.map(({ durationSeconds, weight, completed }) => [durationSeconds, weight, completed]), [[42, 1, false], [55, null, false]]);
  const alreadyPlanned = { ...empty, items: [{ ...withHistory[0], entries: [{ ...withHistory[0].entries[0], completed: true }] }] };
  const unchanged = addTemplate(alreadyPlanned, main, history);
  assert.deepEqual(unchanged, alreadyPlanned.items);
});
test("checkout preserves incomplete sets and restarts elapsed time", () => {
  const workout = { ...empty, items: addTemplate(empty, main) };
  workout.items[0].entries.push({ ...workout.items[0].entries[0], id: "b", completed: true });
  const next = remainingWorkout(workout);
  assert.equal(next.items[0].entries.length, 1);
  assert.equal(next.trainingStartedAt, null);
});
test("retry cleanup removes only the saved entry IDs, not later completed sets", () => {
  const workout = { ...empty, items: addTemplate(empty, main) };
  workout.items[0].entries[0].completed = true;
  workout.items[0].entries.push({ ...workout.items[0].entries[0], id: "later" });
  const next = remainingWorkout(workout, "2026-09-20", new Set([workout.items[0].entries[0].id]));
  assert.deepEqual(next.items[0].entries.map(entry => entry.id), ["later"]);
});

test("saved AI treadmill intervals survive reapplication with different historical durations", () => {
  const treadmill = { id: "treadmill", name: "跑步機", tracking: "time" as const, bodyPart: "腿" as const, restSeconds: 0, createdAt: "" };
  const phases = ["warmup", "main", "main", "main", "main", "cooldown"];
  const durations = [300, 300, 300, 600, 300, 300];
  const input = {
    format: "you-lian-workout", version: 1, name: "35分鐘漸進爬坡",
    items: [2, 5, 8, 10, 7, 0].map((slope, index) => ({
      exerciseId: treadmill.id, phase: phases[index], note: `坡度${slope}%`, restSeconds: 0,
      sets: [{ durationSeconds: durations[index], weight: null }],
    })),
  };
  const imported = parseAiWorkout(JSON.stringify(input), [treadmill]);
  const saved = parseTemplateInput({ name: imported.name, items: templateItems({ ...empty, items: imported.items }) });
  assert(saved);
  const template = { ...main, ...saved };
  const history = [{ date: "2026-09-19", exercises: ["warmup", "main", "cooldown"].map(phase => ({
    exerciseId: treadmill.id, phase, entries: [{ durationSeconds: 180, completed: true, weight: null }],
  })) }] as Parameters<typeof addTemplate>[2];
  const items = addTemplate(empty, template, history);
  assert.deepEqual(items.map(item => item.phase), phases);
  assert.deepEqual(templateItems({ ...empty, items }), saved.items);
  assert.equal(new Set(items.map(item => item.instanceId)).size, 6);
  assert.deepEqual(addTemplate({ ...empty, items }, template, history), items);
  items[1].entries[0].completed = true;
  const partial = { ...empty, items: items.filter((_, index) => index !== 3) };
  const restored = addTemplate(partial, template, history);
  assert.deepEqual(restored.map(item => item.note), input.items.map(item => item.note));
  assert.equal(restored[1].entries[0].completed, true);
});
