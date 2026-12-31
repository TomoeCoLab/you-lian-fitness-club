import { currentGear, preferredDose } from "./gearPreferences";
import { legacyWeight, readEquipment, maxLoad } from "./equipment";
import { templateDoses } from "./cardio";
import type { Checkin, SetDose, WorkoutDraft, WorkoutItem, WorkoutTemplate, WorkoutTemplateItem } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { latestExerciseSetEntries } from "./progress";

export const phaseLabels = { warmup: "熱身", main: "主訓練", cooldown: "收尾" };
export const itemKey = (item: WorkoutItem) => item.instanceId ?? item.exerciseId;

export function unfinishedMovement(items: WorkoutItem[], active?: string) {
  const pending = (item: WorkoutItem) => item.entries.some(entry => !entry.completed);
  return items.find(item => itemKey(item) === active && pending(item)) ?? items.find(pending);
}

export function canCompleteSet(tracking: WorkoutItem["tracking"], entry: SetDose) {
  const value = tracking === "time" ? entry.durationSeconds : entry.reps;
  return value != null && Number.isInteger(value) && value >= 1 && value <= (tracking === "time" ? 86400 : 1000) &&
    (entry.weight == null || (Number.isFinite(entry.weight) && entry.weight >= 0 && entry.weight <= maxLoad(entry.unit))) &&
    !!readEquipment(entry, tracking === "time");
}

// Each existing movement can cover only one interval in the saved plan.
export function matchTemplateItems(workout: WorkoutDraft, template: WorkoutTemplate) {
  const available = new Set(workout.items);
  const matches = template.items.map(item => {
    const phase = item.phase ?? template.kind ?? "main";
    const exerciseId = canonicalExerciseId(item.exerciseId);
    const sameMovement = (existing: WorkoutItem) =>
      canonicalExerciseId(existing.exerciseId) === exerciseId && (existing.phase ?? "main") === phase;
    const existing = workout.items.find(candidate =>
      available.has(candidate) && sameMovement(candidate) && candidate.note === item.note &&
      (!item.entries || (candidate.entries.length === item.entries.length && item.entries.every((set, i) => {
        const actual = candidate.entries[i];
        return set.durationSeconds === actual.durationSeconds && set.reps === actual.reps &&
          set.weight === actual.weight && JSON.stringify(readEquipment(set, item.tracking === "time")) === JSON.stringify(readEquipment(actual, item.tracking === "time"));
      }))));
    if (existing) available.delete(existing);
    // A different timed plan can use this same machine for another phase of
    // work. Only merge changed intervals when they belong to this template.
    const mayReuse = (candidate: WorkoutItem) => sameMovement(candidate) && (
      !item.entries || item.tracking !== "time" ||
      (candidate.templateId ? candidate.templateId === template.id : candidate.templateName === template.name)
    );
    return { item, phase, mayReuse, existing };
  });
  // Reserve exact sets, then notes, before accepting a changed movement.
  for (const match of matches) {
    if (match.existing) continue;
    match.existing = workout.items.find(candidate => available.has(candidate) && match.mayReuse(candidate) && candidate.note === match.item.note);
    if (match.existing) available.delete(match.existing);
  }
  for (const match of matches) {
    if (match.existing) continue;
    match.existing = workout.items.find(candidate => available.has(candidate) && match.mayReuse(candidate));
    if (match.existing) available.delete(match.existing);
  }
  return matches;
}

export function addTemplate(workout: WorkoutDraft, template: WorkoutTemplate, history: Checkin[] = [], scope?: string): WorkoutItem[] {
  const result = [...workout.items];
  const matches = matchTemplateItems(workout, template);
  for (const [index, { item, phase, existing }] of matches.entries()) {
    if (existing) continue;
    const templateEntries = templateDoses(item);
    const previousEntries = item.entries ? null : latestExerciseSetEntries(item.exerciseId, item.exerciseName, phase, history, scope ? currentGear(scope, item.exerciseId) : undefined);
    const entries = previousEntries?.map((entry, index) => ({
      ...entry,
      reps: item.tracking === "reps" ? entry.reps ?? templateEntries[index]?.reps ?? item.reps : null,
      durationSeconds: item.tracking === "time" ? entry.durationSeconds ?? templateEntries[index]?.durationSeconds ?? item.durationSeconds : null,
    })) ?? templateEntries;
    const next: WorkoutItem = { instanceId: crypto.randomUUID(), exerciseId: item.exerciseId, exerciseName: item.exerciseName,
      bodyPart: item.bodyPart, tracking: item.tracking, restSeconds: item.restSeconds, phase, note: item.note, templateName: template.name, templateId: template.id,
      entries: entries.map(entry => ({ ...(!item.entries && scope ? preferredDose(scope, item, entry) : entry), id: crypto.randomUUID(), completed: false })) };
    const rank = { warmup: 0, main: 1, cooldown: 2 };
    const keepOrder = !template.builtIn && !!item.entries;
    const nextExisting = matches.slice(index + 1).find(match => (keepOrder || match.phase === phase) && match.existing)?.existing;
    const insertion = result.findIndex(candidate => candidate === nextExisting || (!keepOrder && rank[candidate.phase ?? "main"] > rank[phase]));
    result.splice(insertion < 0 ? result.length : insertion, 0, next);
  }
  return result;
}

export function templateItems(workout: WorkoutDraft): WorkoutTemplateItem[] {
  return workout.items.map(item => ({ exerciseId: item.exerciseId, exerciseName: item.exerciseName, bodyPart: item.bodyPart,
    tracking: item.tracking, restSeconds: item.restSeconds, phase: item.phase, note: item.note, sets: item.entries.length,
    weight: item.entries.length ? legacyWeight(item.entries[0]) : null, reps: item.tracking === "reps" ? item.entries[0]?.reps ?? 10 : null,
    durationSeconds: item.tracking === "time" ? item.entries[0]?.durationSeconds ?? 30 : null,
    entries: item.entries.map(({ id: _id, completed: _completed, actualSeconds: _actual, plannedSeconds: _planned, ...dose }) => dose) }));
}

export function remainingWorkout(workout: WorkoutDraft, now = new Date().toISOString(), savedEntryIds?: Set<string>): WorkoutDraft {
  return { ...workout, checkoutRequestId: undefined, activeItemKey: undefined, startedAt: now, trainingStartedAt: null, updatedAt: now,
    items: workout.items.map(item => ({ ...item, entries: item.entries.filter(entry => savedEntryIds ? !savedEntryIds.has(entry.id) : !entry.completed) })).filter(item => item.entries.length > 0) };
}
