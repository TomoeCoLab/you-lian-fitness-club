import { exercises } from "../data/exercises";
import type { Exercise, SetDose, WorkoutItem } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { durationLabel, metricsLabel, singlePlanName } from "./cardio";
import { weightLabel } from "./weightLabel";

const equipmentById = new Map(exercises.map(exercise => [exercise.id, exercise.equipment]));
export function equipmentFor(id?: string) {
  return id ? equipmentById.get(canonicalExerciseId(id)) : undefined;
}

export function describeSet(entry: SetDose, exerciseId?: string): string {
  if (entry.durationSeconds != null) {
    return [durationLabel(entry.durationSeconds), metricsLabel(entry), entry.weight != null && `${entry.weight} kg`].filter(Boolean).join(" · ");
  }
  return `${weightLabel(entry.weight, equipmentFor(exerciseId))} × ${entry.reps ?? "—"} 次`;
}

export function describeExercise(exercise: Exercise) {
  const sets = exercise.entries?.filter(entry => entry.completed);
  if (!sets) return `${exercise.sets} 組 · ${weightLabel(exercise.weight, equipmentFor(exercise.exerciseId))} × ${exercise.reps} 次`;
  if (!sets.length) return "尚未完成";
  const seconds = sets.reduce((sum, set) => sum + (set.durationSeconds ?? 0), 0);
  const reps = sets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
  if (!seconds && sets.every(set => set.reps === sets[0].reps && set.weight === sets[0].weight)) {
    return `${sets.length} 組 · ${describeSet(sets[0], exercise.exerciseId)}`;
  }
  return [`${sets.length} 組`, reps && `共 ${reps} 次`, seconds && `共 ${durationLabel(seconds)}`].filter(Boolean).join(" · ");
}

export function completedExercises(items: WorkoutItem[]): Exercise[] {
  return items.flatMap(item => {
    const entries = item.entries.filter(entry => entry.completed);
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
      weight: last.weight,
      reps: last.reps ?? 1,
      entries,
    }];
  });
}

export function workoutTitle(items: WorkoutItem[]) {
  return singlePlanName(items) || "YOU LIAN 指引訓練";
}
