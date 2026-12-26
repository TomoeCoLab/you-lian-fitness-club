import type { ExerciseSetEntry, WorkoutItem } from "../types";

export type Countdown = {
  entryId: string;
  seconds: number;
  kind: "rest" | "work";
  deadline: number;
  pausedRemaining?: number;
};

export function startTimer(entry: ExerciseSetEntry, kind: Countdown["kind"], seconds: number, now = Date.now()): Countdown | null {
  if (!Number.isInteger(seconds) || seconds <= 0) return null;
  return { entryId: entry.id, seconds, kind, deadline: now + seconds * 1000 };
}

export function remainingSeconds(timer: Countdown, now = Date.now()) {
  return timer.pausedRemaining ?? Math.max(0, Math.ceil((timer.deadline - now) / 1000));
}

export function adjustTimer(timer: Countdown, action: "toggle" | "extend" | "reset", now = Date.now()): Countdown {
  const seconds = remainingSeconds(timer, now);
  if (action === "extend") {
    return timer.pausedRemaining == null
      ? { ...timer, deadline: Math.max(now, timer.deadline) + 15_000 }
      : { ...timer, pausedRemaining: seconds + 15 };
  }
  if (action === "reset") return { ...timer, pausedRemaining: undefined, deadline: now + timer.seconds * 1000 };
  if (!seconds) return timer;
  return timer.pausedRemaining == null ? { ...timer, pausedRemaining: seconds }
    : { ...timer, pausedRemaining: undefined, deadline: now + seconds * 1000 };
}

export function timerOwner(timer: Countdown | null, items: WorkoutItem[]) {
  if (!timer || !timer.entryId || !Number.isFinite(timer.deadline) || !Number.isInteger(timer.seconds) || timer.seconds <= 0
    || (timer.kind !== "work" && timer.kind !== "rest")
    || (timer.pausedRemaining != null && (!Number.isInteger(timer.pausedRemaining) || timer.pausedRemaining < 0))) return undefined;
  return items.find(item => item.entries.some(entry => entry.id === timer.entryId &&
    (timer.kind === "rest" ? entry.completed : !entry.completed && entry.durationSeconds === timer.seconds)));
}
