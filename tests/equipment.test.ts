import { test } from "node:test";
import assert from "node:assert/strict";
import type { Checkin, SetDose, WorkoutDraft } from "../src/types.ts";
import { parseAiWorkout } from "../src/lib/aiWorkout.ts";
import { displayMetrics, metricsFromNote, treadmillSummary } from "../src/lib/cardio.ts";
import { canCompleteSet, addTemplate, templateItems } from "../src/lib/workoutPlan.ts";
import { completedExercises, describeSet } from "../src/lib/recordDisplay.ts";
import { validBackupTemplate, validBackupWorkout } from "../src/lib/backupValidation.ts";
import { comparisonGroup, convert, defaultBasis, kilograms, readEquipment } from "../src/lib/equipment.ts";
import { currentGear, preferredDose, rememberGear, reviseDose } from "../src/lib/gearPreferences.ts";
import { parseCheckinInput } from "../worker/checkins.ts";
import { parseTemplateInput } from "../worker/templates.ts";
import { exerciseLines } from "../worker/discord.ts";

const machineId = "37b5869d-0376-422c-b6ff-5da131e634bb";
const movement = { exerciseId: "dumbbell-chest-press", exerciseName: "啞鈴胸推", tracking: "reps" } as const;
const input = (set: object, timed = false) => ({
  custom: { name: timed ? "自訂有氧" : "我的器材", bodyPart: "腿", tracking: timed ? "time" : "reps" },
  phase: "main", restSeconds: 0, sets: [{ ...(timed ? { durationSeconds: 300 } : { reps: 10 }), ...set }],
});
const ai = (...items: object[]) => parseAiWorkout(JSON.stringify({ format: "you-lian-workout", version: 1, name: "器材練習", items }), []);
const empty: WorkoutDraft = { items: [], startedAt: "2026-12-26T00:00:00Z", updatedAt: "2026-12-26T00:00:00Z", workoutDate: "2026-12-26" };

test("equipment data survives AI, template, backup, checkout and Discord without leaking local settings", () => {
  const { items } = ai(
    input({ recording: "weight", weight: 20, basis: "split", rightWeight: 15, rightReps: 8, unit: "lb" }),
    input({ recording: "assisted", weight: 25 }), input({ recording: "level", level: 7 }),
    input({ recording: "assistedLevel", level: 3 }), input({ recording: "bodyweight" }),
    input({ recording: "added", weight: 5 }),
    input({ recording: "treadmill", speedMph: 3, inclinePercent: 4 }, true),
    input({ recording: "treadmill", level: 5, inclineLevel: 2 }, true),
    input({ recording: "bike", rpm: 85, watts: 140, level: 4 }, true),
    input({ recording: "elliptical", inclineLevel: 4, level: 7 }, true),
    input({ recording: "rower", strokesPerMinute: 24, distanceMeters: 1250 }, true),
    input({ recording: "stairs", stepsPerMinute: 50 }, true),
    input({ recording: "distance", distanceMeters: 1000 }, true),
    input({ recording: "loadedTime", unit: "lb", weight: 25 }, true),
  );
  items[0].entries[0].machineId = machineId;
  const plan = { id: "program", name: "器材練習", createdAt: empty.startedAt, updatedAt: empty.updatedAt, items: templateItems({ ...empty, items }) };
  assert(validBackupTemplate(plan));
  assert(validBackupWorkout({ ...empty, items }));
  const saved = parseTemplateInput(plan);
  assert(saved);
  assert.deepEqual(saved.items, JSON.parse(JSON.stringify(plan.items)));
  const restored = addTemplate(empty, { ...plan, items: saved.items });
  assert(restored.every(item => item.entries.every(entry => canCompleteSet(item.tracking, entry))));
  for (const item of restored) item.entries[0].completed = true;
  const completed = completedExercises(restored);
  const parsed = parseCheckinInput({ mode: "detailed", workoutType: "器材", date: "2026-12-26",
    durationMinutes: 75, note: null, exercises: completed });
  assert(parsed);
  assert.deepEqual(parsed.exercises, JSON.parse(JSON.stringify(completed)));
  const summary = exerciseLines(parsed.exercises).join("\n");
  for (const label of ["左 20 lb × 10 次 · 右 15 lb × 8 次", "輔助 −25 kg", "阻力 7 級", "輔助 3 級", "自重", "加重 +5 kg",
    "速度 3.0 mph", "速度 5 級", "轉速 85 rpm", "功率 140 W", "坡度 4 級", "槳頻 24 槳/分", "配速 02:00 /500 m", "估算 250 步",
    "配速 05:00 /km", "25 lb"]) assert(summary.includes(label), label + " not found in " + summary);
  assert(!summary.includes(machineId));
  assert.match(treadmillSummary(completed), /0.40 km（1\/2 段）/);
});

test("units, incompatible combinations and private labels are validated both before import and before storage", () => {
  for (const [bad, timed] of [
    [{ recording: "assisted", weight: -10 }, false], [{ unit: "g" }, false],
    [{ recording: "weight", basis: "split", rightReps: 0 }, false], [{ basis: "split" }, false],
    [{ recording: "level", weight: 10 }, false], [{ recording: "added", level: 5 }, false],
    [{ recording: "bodyweight", weight: 1 }, false], [{ recording: "bike" }, false],
    [{ recording: "stairs", speedKmh: 4 }, true], [{ recording: "treadmill", speedKmh: 6, speedMph: 3 }, true],
    [{ inclinePercent: 1, inclineLevel: 1 }, true], [{ recording: "bike", rpm: 500 }, true],
    [{ machineId: "健身房暱稱" }, false], [{ recording: "__proto__" }, false],
  ] as [Record<string, unknown>, boolean][]) {
    assert.throws(() => ai(input(bad, timed)), JSON.stringify(bad));
    const set = { ...bad, weight: bad.weight ?? null, reps: timed ? null : 10, durationSeconds: timed ? 30 : null };
    assert.equal(parseCheckinInput({ date: "2026-12-26", mode: "detailed", durationMinutes: 30, workoutType: null, note: null,
      exercises: [{ name: "器材", reps: 10, sets: 1, weight: null, entries: [{ ...set, id: "a", completed: true }] }] }), null);
  }
  assert.equal(readEquipment({ recording: "treadmill", speedKmh: NaN }, true), null);
  assert.throws(() => ai(input({ machineId })), /移除個人機台/);
  assert.deepEqual(metricsFromNote("速度 4.0 mph，坡度 3%"), { speedMph: 4, inclinePercent: 3 });
  assert.deepEqual(metricsFromNote("速度 4，坡度 3 級"), {});
  assert.deepEqual(displayMetrics({ recording: "treadmill", level: 6, inclineLevel: 2 }, "速度4km/h，坡度 3%"),
    { recording: "treadmill", level: 6, inclineLevel: 2 });
});

test("load changes convert real units, never turn levels into kilograms or reuse another machine load", () => {
  const set: SetDose = { weight: 10, reps: 10, durationSeconds: null, machineId, unit: "kg", basis: "perHand" };
  const lb = reviseDose(set, movement, { machineId, recording: "weight", basis: "perHand", unit: "lb" });
  assert.equal(lb.weight, 22.046);
  assert.equal(convert(lb.weight!, "lb", "kg"), 10);
  assert(Math.abs(kilograms(100, "lb") - 45.35924) < .00001);
  assert.equal(comparisonGroup(lb, movement.exerciseId), comparisonGroup(set, movement.exerciseId));
  assert.equal(describeSet(lb, movement.exerciseId), "每手 22.046 lb × 10 次");
  assert.equal(reviseDose(lb, movement, { machineId, recording: "level" }).weight, null);
  assert.equal(reviseDose(lb, movement, { recording: "weight", unit: "kg" }).weight, null);
  assert.equal(reviseDose(lb, movement, { machineId, recording: "assisted" }).weight, null);
  assert.equal(defaultBasis("dumbbell-chest-press"), "perHand");
  assert.equal(defaultBasis("dumbbell-row"), "eachSide");
  assert.equal(defaultBasis("dumbbell-squat"), "single");
});

test("gear settings are scoped by both person and movement, and do not alter AI prescriptions", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: (k: string, v: string) => data.set(k, v), getItem: (k: string) => data.get(k) ?? null,
  } });
  try {
    rememberGear("a", movement.exerciseId, { name: "私人機台", unit: "lb", machineId });
    assert.equal(currentGear("b", movement.exerciseId).unit, undefined);
    assert.equal(currentGear("a", "pull-up").machineId, undefined);
    const set: SetDose = { weight: 10, reps: 10, durationSeconds: null };
    const applied = preferredDose("a", movement, set);
    assert.equal(applied.weight, 22.046);
    assert.equal(applied.machineId, machineId);
    assert(!JSON.stringify(applied).includes("私人機台"));
    const template = { id: "a", name: "固定課表", createdAt: empty.startedAt, updatedAt: empty.updatedAt,
      items: [{ ...movement, sets: 1, bodyPart: "胸" as const, restSeconds: 60, ...set, entries: [set] }] };
    const [added] = addTemplate(empty, template, [], "a");
    assert.equal(added.entries[0].weight, 10);
    assert.equal(added.entries[0].machineId, undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("reports and suggestions keep machine and basis separate and compare pounds in kilograms", async () => {
  const { fourWeeks } = await import("../src/lib/fourWeeks.ts");
  const { latestExerciseSetEntries, progressSuggestion } = await import("../src/lib/progress.ts");
  const { exercises } = await import("../src/data/exercises.ts");
  const press = exercises.find(e => e.id === "machine-chest-press")!;
  const entries = [
    { weight: 20, unit: "kg", machineId },
    { weight: 40, unit: "lb", machineId },
    { weight: 50, unit: "kg" },
    { weight: 12, basis: "perHand", machineId },
    { weight: null, recording: "level", level: 10, machineId },
  ].map((e, i) => ({ id: String(i), durationSeconds: null, reps: 8, ...e, completed: true }));
  const record = { date: "2026-12-30", createdAt: "2026-12-30T10:00:00Z", exercises: [
    { name: press.name, exerciseId: press.id, entries, sets: 5, weight: null, reps: 8 },
  ] } as Checkin;
  const result = fourWeeks([record], record.date);
  assert.equal(result.movements.length, 4);
  assert.equal(result.movements.find(m => m.machineId && !m.basis && m.mode === "weight")!.weeks[3].peak!.kg, 20);
  assert.equal(result.movements.find(m => !m.machineId)!.weeks[3].peak!.kg, 50);
  assert.equal(result.movements.find(m => m.mode === "level")!.weeks[3].levelPeak!.level, 10);
  assert.match(progressSuggestion(press, [record], { machineId, recording: "weight" }).meta, /20 kg/);
  assert.equal(latestExerciseSetEntries(press.id, press.name, "main", [record], { machineId, recording: "level" })?.[0].level, 10);
  assert.equal(latestExerciseSetEntries(press.id, press.name, "main", [record], { machineId: crypto.randomUUID() }), null);
});
