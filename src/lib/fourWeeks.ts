import type { Checkin, Exercise } from "../types";
import { todayKey } from "./date";
import { canonicalExerciseId } from "./exerciseGuidance";
import { recordingFor } from "./equipment";

type Session = Pick<Checkin, "date" | "exercises" | "durationMinutes">;
export type WeekTotals = { start: string; end: string; days: number; sessions: number; sets: number; minutes: number };
type MovementWeek = { sets: number; reps: number; seconds: number; peak: { kg: number; reps: number } | null };
type Movement = { id: string; name: string; timed: boolean; assisted: boolean; weeks: MovementWeek[] };
export type FourWeeks = { weeks: WeekTotals[]; movements: Movement[] };

function shift(day: string, delta: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export const startOfReport = (today: string) => shift(today, -27);

function movementKey(exercise: Exercise, timed: boolean) {
  const id = exercise.exerciseId ? canonicalExerciseId(exercise.exerciseId) : "legacy:" + exercise.name;
  return id + (timed ? ":time" : ":reps");
}

// Four consecutive seven-day windows ending on the Taipei calendar date.
// Session duration and timed sets are separate measures and must not be added.
export function fourWeeks(sessions: Session[], today = todayKey()): FourWeeks {
  const start = startOfReport(today);
  const weeks: WeekTotals[] = Array.from({ length: 4 }, (_, i) => ({
    start: shift(start, i * 7), end: shift(start, i * 7 + 6), days: 0, sessions: 0, sets: 0, minutes: 0,
  }));
  const seen = new Set<string>();
  const movements = new Map<string, Movement>();
  for (const session of sessions) {
    const index = weeks.findIndex(w => session.date >= w.start && session.date <= w.end);
    if (index < 0) continue;
    const week = weeks[index];
    week.minutes += session.durationMinutes ?? 0;
    week.sessions++;
    if (!seen.has(session.date)) week.days++;
    seen.add(session.date);
    for (const exercise of session.exercises) {
      const entries = exercise.entries?.filter(e => e.completed)
        ?? Array.from({ length: exercise.sets }, () => ({ weight: exercise.weight, reps: exercise.reps, durationSeconds: null }));
      for (const entry of entries) {
        const timed = entry.durationSeconds != null;
        const mode = recordingFor(entry, exercise.exerciseId, exercise.name);
        const id = movementKey(exercise, timed) + (timed ? "" : ":" + mode);
        let movement = movements.get(id);
        if (!movement) {
          movement = { id, name: exercise.name, timed, assisted: mode === "assisted",
            weeks: weeks.map(() => ({ sets: 0, reps: 0, seconds: 0, peak: null })) };
          movements.set(id, movement);
        }
        const point = movement.weeks[index];
        week.sets++;
        point.sets++;
        point.seconds += entry.durationSeconds ?? 0;
        point.reps += entry.reps ?? 0;
        if (!timed && entry.weight != null && entry.reps != null &&
          (!point.peak || (movement.assisted ? entry.weight < point.peak.kg : entry.weight > point.peak.kg)
            || (entry.weight === point.peak.kg && entry.reps > point.peak.reps))) {
          point.peak = { kg: entry.weight, reps: entry.reps };
        }
      }
    }
  }
  return { weeks, movements: [...movements.values()].sort((a, b) => a.name.localeCompare(b.name, "zh-TW")) };
}
