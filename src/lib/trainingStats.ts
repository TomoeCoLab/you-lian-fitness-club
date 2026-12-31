import type { Checkin, Exercise, LoadBasis, Recording, SetDose } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { comparableLoad, comparisonGroup, equipmentFor, isAssisted, isLevel, kilograms, recordingFor, repetitions, round } from "./equipment";
import { displayMetrics } from "./cardio";

type ExerciseInfo = Pick<Exercise, "name" | "exerciseId" | "note">;
type Session = Pick<Checkin, "date" | "exercises">;

// Volume is external load × repetitions. A missing value has a different
// meaning from an explicit zero. Do not substitute body mass or assistance.
export function volumeKg(set: SetDose, exercise: ExerciseInfo): number | null {
  if (set.durationSeconds != null || !set.reps || set.weight == null) return null;
  const mode = recordingFor(set, exercise.exerciseId, exercise.name);
  if (mode !== "weight" && mode !== "added") return null;
  if (!set.basis && (equipmentFor(exercise.exerciseId) === "啞鈴" || /啞鈴|dumbbell/i.test(exercise.name))) return null;
  const left = kilograms(set.weight, set.unit) * set.reps;
  if (set.basis === "split") {
    if (set.rightWeight == null || !set.rightReps) return null;
    return left + kilograms(set.rightWeight, set.unit) * set.rightReps;
  }
  return left * (set.basis === "perHand" || set.basis === "eachSide" ? 2 : 1);
}

function completedSets(exercise: Exercise): SetDose[] {
  return exercise.entries?.filter(e => e.completed) ??
    Array.from({ length: exercise.sets }, () => ({ reps: exercise.reps, weight: exercise.weight, durationSeconds: null }));
}

export function trainingVolume(exercises: Exercise[]) {
  let kg = 0, counted = 0, omitted = 0;
  for (const exercise of exercises) {
    for (const set of completedSets(exercise)) {
      if (set.durationSeconds != null) continue;
      const value = volumeKg(set, exercise);
      if (value == null) omitted++;
      else { kg += value; counted++; }
    }
  }
  return { kg: round(kg), counted, omitted };
}

export function volumeSummary(exercises: Exercise[]) {
  const { kg, counted, omitted } = trainingVolume(exercises);
  if (!counted) return "";
  return "外加訓練量 " + kg.toLocaleString("zh-TW", { maximumFractionDigits: 2 }) + " kg" +
    (omitted ? " · " + omitted + " 組未計入" : "");
}

export function distanceMeters(set: SetDose, exercise: ExerciseInfo): number | null {
  if (!set.durationSeconds) return null;
  if (recordingFor(set, exercise.exerciseId, exercise.name) !== "treadmill") return set.distanceMeters ?? null;
  const metrics = displayMetrics(set, exercise.note);
  const kmh = metrics.speedKmh ?? (metrics.speedMph == null ? undefined : metrics.speedMph * 1.609344);
  return kmh == null ? null : kmh * set.durationSeconds / 3.6;
}

type Peak = { date: string; value: number; reps?: number };
type SessionPoint = {
  date: string; sets: number; reps: number; seconds: number;
  kg?: number; missing?: boolean; distance?: number; partialDistance?: boolean; load?: number; rightLoad?: number;
};
export type RecordGroup = {
  key: string; name: string; exerciseId?: string; mode: Recording; basis?: LoadBasis; machineId?: string;
  sessions: number; load?: Peak; rightLoad?: Peak; longest?: Peak; farthest?: Peak;
  mostReps?: Peak; maxVolume?: Peak; recent: SessionPoint[];
};
export type PersonalRecords = { groups: RecordGroup[]; volumeKg: number; omitted: number; counted: number };

function peak(previous: Peak | undefined, candidate: Peak, lower = false): Peak {
  if (!previous || (lower ? candidate.value < previous.value : candidate.value > previous.value)) return candidate;
  if (candidate.value !== previous.value) return previous;
  const diff = (candidate.reps ?? 0) - (previous.reps ?? 0);
  return diff > 0 || (diff === 0 && candidate.date > previous.date) ? candidate : previous;
}

export function groupKey(exercise: ExerciseInfo, entry: SetDose) {
  return JSON.stringify([exercise.exerciseId ? canonicalExerciseId(exercise.exerciseId) : "legacy:" + exercise.name,
    comparisonGroup(entry, exercise.exerciseId, exercise.name)]);
}

// Fold one workout at a time. Keep only 12 points per series, but evaluate
// every completed set in the user's history, including older pages.
export function createRecordBook() {
  const groups = new Map<string, RecordGroup>();
  let volume = 0, omitted = 0, counted = 0;
  function add({ date, exercises }: Session) {
    const points = new Map<RecordGroup, SessionPoint>();
    for (const exercise of exercises) for (const set of completedSets(exercise)) {
      const key = groupKey(exercise, set);
      const mode = recordingFor(set, exercise.exerciseId, exercise.name);
      let group = groups.get(key);
      if (!group) {
        group = { key, mode, name: exercise.name, exerciseId: exercise.exerciseId, basis: set.basis,
          machineId: set.machineId, sessions: 0, recent: [] };
        groups.set(key, group);
      }
      let point = points.get(group);
      if (!point) {
        point = { date, sets: 0, reps: 0, seconds: 0 };
        points.set(group, point);
      }
      point.sets++;
      if (set.durationSeconds != null) {
        point.seconds += set.durationSeconds;
        const meters = distanceMeters(set, exercise);
        if (meters != null) point.distance = (point.distance ?? 0) + meters;
        else point.partialDistance = true;
        continue;
      }
      point.reps += repetitions(set);
      const load = comparableLoad(set, mode);
      if (set.reps && load != null) {
        group.load = peak(group.load, { date, value: load, reps: set.reps }, isAssisted(mode));
        point.load = point.load == null ? load : (isAssisted(mode) ? Math.min : Math.max)(point.load, load);
      }
      if (set.basis === "split" && set.rightWeight != null && set.rightReps) {
        const right = round(kilograms(set.rightWeight, set.unit), 3);
        group.rightLoad = peak(group.rightLoad, { date, value: right, reps: set.rightReps });
        point.rightLoad = Math.max(point.rightLoad ?? 0, right);
      }
      if (set.reps && mode === "bodyweight") group.mostReps = peak(group.mostReps, { date, value: set.reps });
      const amount = volumeKg(set, exercise);
      if (amount == null) { point.missing = true; omitted++; }
      else {
        point.kg = (point.kg ?? 0) + amount;
        volume += amount; counted++;
      }
    }
    for (const [group, point] of points) {
      if (point.seconds) group.longest = peak(group.longest, { date, value: point.seconds });
      if (point.kg != null) {
        point.kg = round(point.kg);
        if (!point.missing) group.maxVolume = peak(group.maxVolume, { date, value: point.kg });
      }
      if (point.distance != null) {
        point.distance = round(point.distance, 1);
        if (!point.partialDistance) group.farthest = peak(group.farthest, { date, value: point.distance });
      }
      group.sessions++;
      group.recent.push(point);
      group.recent.sort((a, b) => b.date.localeCompare(a.date));
      if (group.recent.length > 12) group.recent.pop();
    }
  }
  function result(): PersonalRecords {
    return { groups: [...groups.values()].sort((a, b) => b.recent[0].date.localeCompare(a.recent[0].date) ||
      a.name.localeCompare(b.name, "zh-TW")), volumeKg: round(volume), omitted, counted };
  }
  return { add, result };
}

export function personalRecords(sessions: Session[]) {
  const book = createRecordBook();
  for (const session of sessions) book.add(session);
  return book.result();
}

export function recordUnit(mode: Recording) {
  return isLevel(mode) ? "級" : "kg";
}
