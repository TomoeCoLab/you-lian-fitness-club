import type { EquipmentSettings, LoadBasis, Recording, SetDose, WorkoutItem } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { basisNames, convert, defaultBasis, equipmentFor, isLevel, recordingFor, supportsBasis, validRecording } from "./equipment";
import { cardioFields, timedFields, type CardioKey } from "./cardio";

export type GearProfile = EquipmentSettings & {
  name: string;
  seat?: string;
  grip?: string;
  barKg?: number;
  platesKg?: number[];
  speedUnit?: "speedKmh" | "speedMph" | "level";
  slopeUnit?: "inclinePercent" | "inclineLevel";
};
export type GearBook = { active?: string; profiles: GearProfile[] };
const key = (scope: string, exerciseId: string) => "you-lian:equipment:v1:" + scope + ":" + canonicalExerciseId(exerciseId);

export function gearBook(scope: string, exerciseId: string): GearBook {
  try {
    const book = JSON.parse(localStorage.getItem(key(scope, exerciseId)) ?? "null") as GearBook;
    if (book && Array.isArray(book.profiles) && book.profiles.every(p => p && typeof p.name === "string" &&
      (p.machineId === undefined || typeof p.machineId === "string") &&
      (p.unit === undefined || p.unit === "kg" || p.unit === "lb") &&
      (p.basis === undefined || Object.hasOwn(basisNames, p.basis)) &&
      (p.recording === undefined || validRecording(p.recording, true) || validRecording(p.recording, false)))) return book;
  } catch { /* Browser storage is optional. */ }
  return { profiles: [] };
}
export function profileFor(book: GearBook, id?: string): GearProfile {
  return book.profiles.find(p => p.machineId === id) ??
    (id ? { name: "機台 " + id.slice(0, 4), machineId: id } : { name: "未指定機台" });
}
export function currentGear(scope: string, id: string) {
  const book = gearBook(scope, id);
  return profileFor(book, book.active);
}
export function rememberGear(scope: string, id: string, profile: GearProfile) {
  const book = gearBook(scope, id);
  const next: GearBook = {
    active: profile.machineId,
    profiles: [...book.profiles.filter(p => p.machineId !== profile.machineId), profile],
  };
  localStorage.setItem(key(scope, id), JSON.stringify(next));
  return next;
}

type Movement = Pick<WorkoutItem, "exerciseId" | "exerciseName" | "tracking">;

export function doseSettings(set: SetDose, movement: Movement): EquipmentSettings {
  const recording = set.recording ?? (movement.tracking === "time" && set.durationSeconds == null ? "time" :
    recordingFor(set, movement.exerciseId, movement.exerciseName));
  return {
    recording,
    unit: isLevel(recording) || recording === "bodyweight" ? undefined : set.unit ?? "kg",
    basis: supportsBasis(recording) ? set.basis : undefined,
    machineId: set.machineId,
  };
}

// Only change uncompleted rows. A resistance level, an assistance amount and
// a load on a different machine are never interchangeable.
export function reviseDose<T extends SetDose>(set: T, movement: Movement, settings: EquipmentSettings): T {
  const before = doseSettings(set, movement);
  const mode = settings.recording ?? before.recording!;
  const unit = settings.unit ?? before.unit ?? "kg";
  const differentMachine = before.machineId !== settings.machineId && !!before.machineId;
  const differentLoad = before.recording !== mode && !(movement.tracking === "time" && mode === "loadedTime");
  const clear = differentMachine || differentLoad || isLevel(mode) || mode === "bodyweight";
  const basis = supportsBasis(mode) ? settings.basis : undefined;
  const load = (value?: number | null) => clear || value == null ? null : convert(value, before.unit ?? "kg", unit);
  const result = { ...set, recording: mode, machineId: settings.machineId, basis,
    unit: isLevel(mode) || mode === "bodyweight" ? undefined : unit, weight: load(set.weight),
    rightWeight: basis === "split" ? load(set.rightWeight) : undefined,
    rightReps: basis === "split" ? set.rightReps ?? set.reps : undefined,
  };
  if (differentMachine || before.recording !== mode) {
    for (const k of Object.keys(cardioFields) as CardioKey[]) {
      if (differentMachine || !(mode in timedFields) || !timedFields[mode as keyof typeof timedFields].includes(k)) delete result[k];
    }
    if (movement.tracking === "time") result.metricsSource = "manual";
  }
  return result;
}

// Exact AI and saved per-set prescriptions never pass through this function.
export function preferredDose<T extends SetDose>(scope: string, item: Movement, set: T, explicit?: Recording): T {
  const profile = currentGear(scope, item.exerciseId);
  const prior = doseSettings(set, item);
  const requested = explicit ?? profile.recording;
  const mode = requested && validRecording(requested, item.tracking === "time") ? requested :
    (equipmentFor(item.exerciseId) === "彈力帶" && !set.recording && set.weight == null ? "level" : prior.recording!);
  const basis: LoadBasis | undefined = supportsBasis(mode) ? profile.basis ?? set.basis ?? defaultBasis(item.exerciseId) : undefined;
  if (!requested && !profile.unit && !profile.machineId && !basis && mode === prior.recording) return set;
  return reviseDose(set, item, { recording: mode, unit: profile.unit ?? set.unit, basis, machineId: profile.machineId ?? set.machineId });
}
