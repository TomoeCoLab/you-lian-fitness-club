import { exercises } from "../data/exercises";
import type { GuideExercise, WorkoutItem } from "../types";
import { canonicalExerciseId, exerciseAliases } from "./exerciseGuidance";
import { itemKey } from "./workoutPlan";

// Prefer the same movement pattern. A body part alone never implies equivalence.
const patterns = [
  "dumbbell-chest-press barbell-bench-press smith-bench-press machine-chest-press seated-cable-chest-press push-up incline-push-up wall-push-up",
  "incline-dumbbell-press incline-barbell-press smith-incline-press dumbbell-chest-press machine-chest-press",
  "cable-fly high-to-low-cable-fly pec-deck dumbbell-fly",
  "dumbbell-row seated-row landmine-row band-row chest-supported-dumbbell-row chest-supported-machine-row smith-bent-over-row barbell-bent-over-row",
  "lat-pulldown assisted-pull-up pull-up",
  "straight-arm-pulldown dumbbell-pullover",
  "machine-shoulder-press dumbbell-shoulder-press standing-barbell-press smith-seated-shoulder-press arnold-press",
  "reverse-pec-deck bent-over-dumbbell-reverse-fly chest-supported-reverse-fly single-arm-cable-reverse-fly cable-face-pull",
  "dumbbell-lateral-raise single-arm-cable-lateral-raise",
  "dumbbell-squat smith-squat bodyweight-squat barbell-back-squat barbell-front-squat hack-squat leg-press dumbbell-sumo-squat chair-sit-to-stand",
  "reverse-lunge dumbbell-static-split-squat dumbbell-lunge dumbbell-bulgarian-split-squat",
  "barbell-deadlift kettlebell-deadlift romanian-deadlift dumbbell-romanian-deadlift bodyweight-hip-hinge",
  "machine-hip-thrust glute-bridge standing-cable-glute-kickback",
  "machine-hip-abduction supported-hip-abduction",
  "lying-leg-curl leg-curl",
  "standing-calf-raise dumbbell-standing-calf-raise supported-calf-raise",
  "dumbbell-curl barbell-curl dumbbell-hammer-curl reverse-dumbbell-curl incline-dumbbell-curl machine-preacher-curl standing-cable-curl bayesian-cable-curl dumbbell-concentration-curl",
  "cable-triceps-pushdown dumbbell-overhead-triceps-extension seated-dumbbell-overhead-extension low-cable-overhead-extension high-cable-overhead-extension lying-ez-bar-triceps-extension single-arm-dumbbell-kickback diamond-push-up",
  "dead-bug heel-slide bird-dog pelvic-tilt",
  "supine-crunch kneeling-cable-crunch bicycle-crunch",
  "chair-hamstring-stretch seated-forward-fold",
].map(group => group.split(" "));

export function substitutionChoices(source: WorkoutItem) {
  const id = canonicalExerciseId(source.exerciseId);
  const current = exercises.find(e => e.id === id);
  const similar = new Set(patterns.filter(pattern => pattern.includes(id)).flat());
  return exercises.filter(e => !exerciseAliases[e.id] && e.id !== id && e.tracking === source.tracking)
    .map(exercise => ({
      exercise,
      similar: similar.has(exercise.id),
      samePart: exercise.bodyParts.includes(source.bodyPart),
      sameEquipment: exercise.equipment === current?.equipment,
    }))
    .sort((a, b) => Number(b.similar) - Number(a.similar) || Number(b.samePart) - Number(a.samePart)
      || Number(a.sameEquipment) - Number(b.sameEquipment) || Number(a.exercise.difficulty === "進階") - Number(b.exercise.difficulty === "進階"));
}

export function substituteMovement(items: WorkoutItem[], sourceKey: string, target: GuideExercise, weight: number | null) {
  const index = items.findIndex(item => itemKey(item) === sourceKey);
  const source = items[index];
  if (!source || target.tracking !== source.tracking || source.exerciseId === target.id) throw new Error("請選擇相同紀錄方式的其他動作。");
  if (weight != null && (!Number.isFinite(weight) || weight < 0 || weight > 1000)) throw new Error("請重新確認重量。");
  const completed = source.entries.filter(e => e.completed);
  const remaining = source.entries.length - completed.length;
  if (!remaining) throw new Error("這個動作已完成。");
  if (completed.length && items.length >= 20) throw new Error("已達 20 個動作，請先儲存已完成的組數。");
  const next: WorkoutItem = {
    instanceId: crypto.randomUUID(), exerciseId: target.id, exerciseName: target.name, bodyPart: target.bodyParts[0],
    tracking: target.tracking, restSeconds: target.recommendation.restSeconds, phase: source.phase, templateName: source.templateName, templateId: source.templateId,
    entries: Array.from({ length: remaining }, () => ({
      id: crypto.randomUUID(), completed: false, weight, reps: target.recommendation.reps, durationSeconds: target.recommendation.durationSeconds,
    })),
  };
  const result = items.slice();
  result.splice(index, 1, ...(completed.length ? [{ ...source, entries: completed }] : []), next);
  return { items: result, targetKey: itemKey(next) };
}
