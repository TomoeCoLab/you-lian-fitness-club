import { test } from "node:test";
import assert from "node:assert/strict";
import type { Exercise, ExerciseSetEntry, SetDose } from "../src/types.ts";
import { trainingVolume, personalRecords, volumeSummary, volumeKg } from "../src/lib/trainingStats.ts";
import { fourWeeks } from "../src/lib/fourWeeks.ts";
import { parseAiWorkout } from "../src/lib/aiWorkout.ts";
import { completedExercises } from "../src/lib/recordDisplay.ts";
import { parsePlates, loadedTotal, platePlan } from "../src/lib/plates.ts";
import { massOn, updateMass, measurements, validMeasurement, theoreticalLoad } from "../src/lib/bodyMass.ts";
import { exerciseLines } from "../worker/discord.ts";

const set = (patch: Partial<ExerciseSetEntry>): ExerciseSetEntry => ({
  id: crypto.randomUUID(), weight: null, durationSeconds: null, reps: 10, completed: true, ...patch,
});
const movement = (entries: ExerciseSetEntry[], id = "machine-chest-press"): Exercise => ({
  exerciseId: id, name: "胸推機", weight: null, reps: 10, sets: entries.length, entries,
});

test("completed dumbbell chest presses count both hands, with exact per-set loads and reps", () => {
  const { items } = parseAiWorkout(JSON.stringify({ format: "you-lian-workout", version: 1, name: "胸推",
    items: [{ exerciseId: "dumbbell-chest-press", phase: "main", restSeconds: 0,
      sets: [{ weight: 10, reps: 12 }, { weight: 12, reps: 10 }, { weight: 14, reps: 8 }, { weight: 100, reps: 10 }] }] }), []);
  items[0].entries.slice(0, 3).forEach(e => e.completed = true);
  const list = completedExercises(items);
  assert.deepEqual(trainingVolume(list), { kg: 704, counted: 3, omitted: 0 });
  assert.equal(volumeSummary(list), "外加訓練量 704 kg");
  assert.match(exerciseLines(list).join("\n"), /每手 10 kg × 12 次/);
  assert.match(exerciseLines(list).join("\n"), /外加訓練量 704 kg/);
  const sessions = [{ exercises: list, date: "2026-12-30", durationMinutes: 12 }];
  const report = fourWeeks(sessions, "2026-12-30");
  assert.equal(report.movements[0].weeks[3].kg, 704);
  const book = personalRecords(sessions);
  assert.equal(book.groups[0].load?.value, 14);
  assert.equal(book.groups[0].load?.reps, 8);
  assert.equal(book.groups[0].maxVolume?.value, 704);
  assert.equal(book.volumeKg, 704);
});

test("volume and personal bests separate sides, bodyweight, equipment levels, blanks and unfinished sets", () => {
  const workout = movement([
    set({ weight: 20, basis: "total" }), set({ weight: 10, basis: "single" }),
    set({ weight: 10, basis: "eachSide" }), set({ weight: 10, basis: "left" }),
    set({ weight: 12, reps: 10, basis: "split", rightWeight: 11, rightReps: 8 }),
    set({ weight: 50, unit: "lb", reps: 5 }), set({ weight: 0 }), set({ weight: null }),
    set({ weight: 50, recording: "assisted" }), set({ recording: "bodyweight" }),
    set({ weight: 5, recording: "added" }), set({ recording: "level", level: 6 }),
    set({ weight: 50, completed: false }), set({ weight: 20, reps: null, durationSeconds: 40 }),
  ]);
  assert.deepEqual(trainingVolume([workout]), { kg: 971.4, counted: 8, omitted: 4 });
  assert.equal(volumeKg(set({ weight: 10 }), { name: "啞鈴胸推" }), null);
  assert.equal(volumeKg(set({ weight: 10, basis: "split", rightReps: 4 }), workout), null);
  const result = personalRecords([{ date: "2026-12-31", exercises: [workout] }]);
  const split = result.groups.find(g => g.basis === "split")!;
  assert.equal(split.load?.value, 12);
  assert.equal(split.rightLoad?.value, 11);
  assert.equal(split.rightLoad?.reps, 8);
  assert.equal(split.maxVolume?.value, 208);
  assert.equal(split.recent[0].reps, 18);
  assert.equal(split.recent[0].load, 12);
  assert.equal(split.recent[0].rightLoad, 11);
  assert.equal(result.groups.find(g => !g.basis && g.mode === "weight")?.maxVolume, undefined);
  assert.equal(result.groups.find(g => g.mode === "level")?.maxVolume, undefined);
  assert.equal(result.groups.find(g => g.mode === "assisted")?.maxVolume, undefined);
});

test("lifetime bests survive a short recent trend window and assistance improves downwards, including zero", () => {
  const record = (n: number) => ({ date: new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10), exercises: [
    movement([set({ weight: !n ? 90 : 30, reps: 10 })]),
    movement([set({ weight: !n ? 0 : 40, reps: 8 }), set({ weight: null, reps: 25 })], "assisted-pull-up"),
    movement([set({ level: 2 + n, recording: "assistedLevel" })], "bands"),
  ] });
  const groups = personalRecords(Array.from({ length: 150 }, (_, i) => record(i))).groups;
  assert.equal(groups.find(g => g.mode === "weight")?.load?.value, 90);
  assert.equal(groups.find(g => g.mode === "assisted")?.load?.value, 0);
  assert.equal(groups.find(g => g.mode === "assistedLevel")?.load?.value, 2);
  assert(groups.every(g => g.recent.length === 12 && g.sessions === 150 && g.recent[0].date === record(149).date));
});

test("distance and duration aggregate by workout, excluding rests and unknown speed levels", () => {
  const treadmill = (entry: ExerciseSetEntry, note?: string): Exercise => ({
    ...movement([entry], "treadmill"), name: "跑步機", note,
  });
  const work = (patch: Partial<SetDose>) => set({ reps: null, durationSeconds: 300, ...patch });
  const known = [treadmill(work({}), "坡度10%，速度 6 km/h"), treadmill(work({ speedKmh: 6 }))];
  const sessions = [{ date: "2026-12-29", exercises: known, durationMinutes: 120 },
    { date: "2026-12-30", exercises: [...known, treadmill(work({ level: 10 }))], durationMinutes: 180 }];
  const { groups } = personalRecords(sessions);
  assert.equal(groups[0].longest?.value, 900);
  assert.equal(groups[0].farthest?.value, 1000);
  assert.equal(groups[0].farthest?.date, "2026-12-29");
  assert(groups[0].recent[0].partialDistance);
  const weekly = fourWeeks(sessions, "2026-12-30").movements[0].weeks[3];
  assert.equal(weekly.seconds, 1500);
  assert.equal(weekly.meters, 2000);
  assert(weekly.missingMeters);
});

test("symmetric plates solve non-greedy combinations, nearest lower totals and reverse with decimals", () => {
  const available = parsePlates("20, 15、 10， 5 2.5 1.25 2.5")!;
  assert.deepEqual(available, [20, 15, 10, 5, 2.5, 1.25]);
  const exact = platePlan(82.5, 20, available)!;
  assert.equal(exact.exact, true);
  assert.equal(exact.side.reduce((n, p) => n + p.count, 0), 3);
  assert.equal(loadedTotal(20, exact.side), 82.5);
  assert.deepEqual(platePlan(32, 20, [4, 3])?.side, [{ size: 3, count: 2 }]);
  assert.deepEqual(platePlan(20, 20, available), { side: [], total: 20, exact: true });
  assert.equal(platePlan(83, 20, available)?.total, 82.5);
  assert.equal(platePlan(83, 20, available)?.exact, false);
  assert.equal(platePlan(15, 20, available), null);
  assert.equal(platePlan(Infinity, 20, available), null);
  assert.equal(parsePlates("20, 0, 10"), null);
  assert.equal(parsePlates("15, kg"), null);
  for (let target = 0; target <= 120; target += .25) {
    const plan = platePlan(target, 0, [2.5, 1.25])!;
    assert.equal(loadedTotal(0, plan.side), Math.floor(target / 2.5) * 2.5);
  }
});

test("private, dated body mass is editable and erasable without linking it to shared exercises", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: (k: string, v: string) => map.set(k, v), getItem: (k: string) => map.get(k) ?? null, removeItem: (k: string) => map.delete(k),
  } });
  try {
    assert(!validMeasurement({ date: "2026-02-30", kg: 70 }));
    assert(!validMeasurement({ date: "2025-01-01", kg: 0 }));
    updateMass("a", "2025-01-01", 72);
    updateMass("a", "2025-02-01", 70);
    const updated = updateMass("a", "2025-01-01", 71);
    assert.equal(updated.length, 2);
    assert.equal(massOn(updated, "2025-01-20")?.kg, 71);
    assert.equal(massOn(updated, "2024-12-31"), null);
    assert.equal(measurements("b").length, 0);
    const assisted = set({ recording: "assisted", weight: 30 });
    assert.equal(theoreticalLoad(70, assisted), 40);
    assert.equal(theoreticalLoad(70, set({ recording: "bodyweight" })), 70);
    assert.equal(theoreticalLoad(70, set({ recording: "added", weight: 5 })), 75);
    assert.equal(theoreticalLoad(70, set({ recording: "assisted", weight: 80 })), null);
    assert.equal(theoreticalLoad(70, set({ recording: "assistedLevel", level: 8 })), null);
    assert.doesNotMatch(exerciseLines([movement([assisted])]).join(" "), /70 kg|40 kg|體重/);
    updateMass("a", "2025-01-01", null);
    updateMass("a", "2025-02-01", null);
    assert.equal(map.size, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
