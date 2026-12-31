import type { Checkin, Exercise, SetDose, Recording, LoadBasis } from "../types";
import { todayKey } from "./date";
import { distanceMeters, groupKey, volumeKg } from "./trainingStats";
import { comparableLoad, isAssisted, isLevel, kilograms, recordingFor, repetitions, round } from "./equipment";

type Session = Pick<Checkin, "date" | "exercises" | "durationMinutes">;
export type WeekTotals = { start: string; end: string; days: number; sessions: number; sets: number; minutes: number };
type Peak = { kg: number; reps: number };
type MovementWeek = { sets: number; reps: number; seconds: number; peak: Peak | null;
  kg?: number; omitted?: number; meters?: number; missingMeters?: boolean;
  rightPeak?: Peak; levelPeak?: { level: number; reps: number };
};
type Movement = { id: string; exerciseId?: string; machineId?: string; basis?: LoadBasis; mode: Recording; name: string; timed: boolean; assisted: boolean; weeks: MovementWeek[] };
export type FourWeeks = { weeks: WeekTotals[]; movements: Movement[] };

function shift(day: string, delta: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export const startOfReport = (today: string) => shift(today, -27);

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
      const entries: SetDose[] = exercise.entries?.filter(e => e.completed)
        ?? Array.from({ length: exercise.sets }, () => ({ weight: exercise.weight, reps: exercise.reps, durationSeconds: null }));
      for (const entry of entries) {
        const timed = entry.durationSeconds != null;
        const mode = recordingFor(entry, exercise.exerciseId, exercise.name);
        const id = groupKey(exercise, entry);
        let movement = movements.get(id);
        if (!movement) {
          movement = { id, exerciseId: exercise.exerciseId, machineId: entry.machineId, mode, basis: entry.basis, name: exercise.name, timed, assisted: isAssisted(mode),
            weeks: weeks.map(() => ({ sets: 0, reps: 0, seconds: 0, peak: null })) };
          movements.set(id, movement);
        }
        const point = movement.weeks[index];
        week.sets++;
        point.sets++;
        point.seconds += entry.durationSeconds ?? 0;
        point.reps += repetitions(entry);
        if (timed) {
          const distance = distanceMeters(entry, exercise);
          if (distance != null) point.meters = (point.meters ?? 0) + distance;
          else point.missingMeters = true;
          continue;
        }
        const volume = volumeKg(entry, exercise);
        if (volume != null) point.kg = (point.kg ?? 0) + volume;
        else point.omitted = (point.omitted ?? 0) + 1;
        if (entry.reps == null) continue;
        const load = comparableLoad(entry, mode);
        const better = (value: number, reps: number, previous?: number, previousReps = 0) =>
          previous == null || (movement.assisted ? value < previous : value > previous) || (value === previous && reps > previousReps);
        if (isLevel(mode)) {
          if (load != null && better(load, entry.reps, point.levelPeak?.level, point.levelPeak?.reps))
            point.levelPeak = { level: load, reps: entry.reps };
          continue;
        }
        if (load != null && better(load, entry.reps, point.peak?.kg, point.peak?.reps)) {
          point.peak = { kg: load, reps: entry.reps };
        }
        if (entry.basis === "split" && entry.rightWeight != null && entry.rightReps != null) {
          const kg = round(kilograms(entry.rightWeight, entry.unit), 3);
          if (better(kg, entry.rightReps, point.rightPeak?.kg, point.rightPeak?.reps)) point.rightPeak = { kg, reps: entry.rightReps };
        }
      }
    }
  }
  return { weeks, movements: [...movements.values()].sort((a, b) => a.name.localeCompare(b.name, "zh-TW")) };
}
