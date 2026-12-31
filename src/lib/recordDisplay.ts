import { legacyWeight, loadLabel, repetitions } from "./equipment";
import type { Exercise, SetDose, WorkoutItem } from "../types";
import { displayMetrics, durationLabel, metricsLabel, singlePlanName } from "./cardio";

export function describeSet(entry: SetDose & { actualSeconds?: number; plannedSeconds?: number }, exerciseId?: string, note?: string, name?: string): string {
  if (entry.durationSeconds != null) {
    return [durationLabel(entry.actualSeconds ?? entry.durationSeconds),
      (entry.actualSeconds || entry.plannedSeconds) && "原訂 " + durationLabel(entry.plannedSeconds ?? entry.durationSeconds),
      metricsLabel(displayMetrics(entry, note), entry.actualSeconds ?? entry.durationSeconds), entry.weight != null && `${entry.weight} ${entry.unit ?? "kg"}`].filter(Boolean).join(" · ");
  }
  if (entry.basis === "split") {
    const left = loadLabel({ ...entry, basis: "left" }, exerciseId, name);
    const right = loadLabel({ ...entry, basis: "right", weight: entry.rightWeight ?? null }, exerciseId, name);
    return left + " × " + (entry.reps ?? "—") + " 次 · " + right + " × " + (entry.rightReps ?? "—") + " 次";
  }
  return `${loadLabel(entry, exerciseId, name)} × ${entry.reps ?? "—"} 次`;
}

export function describeExercise(exercise: Exercise) {
  const sets = exercise.entries?.filter(entry => entry.completed);
  if (!sets) return `${exercise.sets} 組 · ${loadLabel(exercise, exercise.exerciseId, exercise.name)} × ${exercise.reps} 次`;
  if (!sets.length) return "尚未完成";
  const seconds = sets.reduce((sum, set) => sum + (set.durationSeconds ?? 0), 0);
  const reps = sets.reduce((sum, set) => sum + repetitions(set), 0);
  if (!seconds && sets.every(set => describeSet(set, exercise.exerciseId, exercise.note, exercise.name) === describeSet(sets[0], exercise.exerciseId, exercise.note, exercise.name))) {
    return `${sets.length} 組 · ${describeSet(sets[0], exercise.exerciseId, exercise.note, exercise.name)}`;
  }
  return [`${sets.length} 組`, reps && `共 ${reps} 次`, seconds && `共 ${durationLabel(seconds)}`].filter(Boolean).join(" · ");
}

export function completedExercises(items: WorkoutItem[]): Exercise[] {
  return items.flatMap(item => {
    const entries = item.entries.filter(entry => entry.completed).map(({ actualSeconds, ...entry }) => {
      if (!actualSeconds || !entry.durationSeconds || actualSeconds >= entry.durationSeconds) return entry;
      // Do not credit a planned rowing, cycling or running distance for a partial interval.
      const { distanceMeters: _target, ...partial } = entry;
      return { ...partial, durationSeconds: actualSeconds, plannedSeconds: entry.durationSeconds };
    });
    if (!entries.length) return [];
    const last = entries[entries.length - 1];
    return [{
      name: item.exerciseName,
      phase: item.phase,
      note: item.note?.trim() || undefined,
      sessionNote: item.sessionNote?.trim() || undefined,
      exerciseId: item.exerciseId,
      sets: entries.length,
      // The legacy scalar fields remain for old clients. All displays use the actual sets.
      weight: legacyWeight(last),
      reps: last.reps ?? 1,
      entries,
    }];
  });
}

export function workoutTitle(items: WorkoutItem[]) {
  return singlePlanName(items) || "YOU LIAN 指引訓練";
}
