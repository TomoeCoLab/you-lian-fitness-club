import type { ExerciseSetEntry, WorkoutItem } from "../types";
import { isCardio, timedRecording } from "./cardio";
import { type Countdown, startTimer, remainingSeconds, timerOwner } from "./timer";
import { canCompleteSet, itemKey } from "./workoutPlan";

export function intervalBlock(items: WorkoutItem[], index: number) {
  const item = items[index];
  const belongs = (other?: WorkoutItem) => other && other.exerciseId === item.exerciseId
    && other.templateId === item.templateId && other.templateName === item.templateName && isCardio(other)
    && other.entries[0]?.machineId === item.entries[0]?.machineId
    && timedRecording(other.exerciseName, other.entries[0]) === timedRecording(item.exerciseName, item.entries[0]);
  let first = index, end = index + 1;
  while (first > 0 && belongs(items[first - 1])) first--;
  while (belongs(items[end])) end++;
  const segments = items.slice(first, end).flatMap(movement =>
    movement.entries.map(set => ({ movement, set })));
  return { first, end, segments };
}

function replaceEntry(items: WorkoutItem[], item: WorkoutItem, entry: ExerciseSetEntry, patch: Partial<ExerciseSetEntry>) {
  return items.map(m => m === item ? { ...m, entries: m.entries.map(e => e === entry ? { ...e, ...patch } : e) } : m);
}

export type IntervalChange = { items: WorkoutItem[]; focus: string; timer: Countdown | null };

// Advance from the original deadline, even if the browser suspended JS for several intervals.
// User-triggered transitions always start from now. Never auto-start a different movement.
export function advanceIntervals(items: WorkoutItem[], timer: Countdown, auto: boolean, now: number, manual = false): IntervalChange | null {
  const owner = timerOwner(timer, items);
  if (!owner || !isCardio(owner) || (!manual && (!auto || timer.pausedRemaining != null || remainingSeconds(timer, now)))) return null;
  const { segments } = intervalBlock(items, items.indexOf(owner));
  let position = segments.findIndex(s => s.set.id === timer.entryId);
  let focus = itemKey(owner);
  let active: Countdown | null = timer;
  const done = new Map<string, number | undefined>();
  const finish = (): IntervalChange => ({
    items: done.size ? items.map(m => m.entries.some(e => done.has(e.id)) ? {
      ...m, entries: m.entries.map(e => done.has(e.id) ? { ...e, completed: true, actualSeconds: done.get(e.id) } : e),
    } : m) : items, focus, timer: active,
  });
  while (active && position >= 0 && (manual || active.deadline <= now)) {
    const { movement, set } = segments[position];
    const boundary: number = manual ? now : active.deadline;
    const next = segments.findIndex((s, i) => i > position && !s.set.completed);
    if (active.kind === "work") {
      if (!canCompleteSet("time", set)) return null;
      const actual = active.seconds - remainingSeconds(active, now);
      if (actual < 1) return null;
      done.set(set.id, actual < active.seconds ? actual : undefined);
      if (movement.restSeconds && (next >= 0 || items.some(m => m.entries.some(e => !e.completed && !done.has(e.id))))) {
        active = startTimer(set, "rest", movement.restSeconds, boundary);
        if (!auto || manual) return finish();
        continue;
      }
    }
    active = null;
    if (next < 0) break;
    position = next;
    const target = segments[next];
    focus = itemKey(target.movement);
    if (auto && canCompleteSet("time", target.set) && set.machineId === target.set.machineId &&
        timedRecording(movement.exerciseName, set) === timedRecording(target.movement.exerciseName, target.set)) {
      active = startTimer(target.set, "work", target.set.durationSeconds!, boundary);
    }
    manual = false;
  }
  return finish();
}

export function returnToInterval(items: WorkoutItem[], movement: WorkoutItem, set: ExerciseSetEntry, now: number,
  paused = false): IntervalChange {
  const timer = canCompleteSet("time", set) ? startTimer(set, "work", set.durationSeconds!, now) : null;
  if (timer) {
    const remaining = timer.seconds - (set.actualSeconds ?? 0);
    timer.deadline = now + remaining * 1000;
    if (paused) timer.pausedRemaining = remaining;
  }
  return { items: replaceEntry(items, movement, set, { completed: false, actualSeconds: undefined }), focus: itemKey(movement), timer };
}
