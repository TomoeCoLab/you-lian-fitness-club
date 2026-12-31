import { readEquipment, maxLoad, validRecording } from "./equipment";

type Data = Record<string, unknown>;
const record = (value: unknown): value is Data => !!value && typeof value === "object" && !Array.isArray(value);
const parts = new Set<unknown>(["胸", "背", "腿", "肩", "手臂", "核心"]);
const text = (value: unknown, max = 200): value is string => typeof value === "string" && value.length <= max;
const required = (value: unknown, max = 200) => text(value, max) && value.trim().length > 0;
const optional = (value: unknown, max = 200) => value === undefined || text(value, max);
const date = (value: unknown) => text(value) && Number.isFinite(Date.parse(value));
const number = (value: unknown, max: number, min = 0): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const count = (value: unknown, max: number, min = 1) => number(value, max, min) && Number.isInteger(value);
const phase = (value: unknown) => value === undefined || value === "warmup" || value === "main" || value === "cooldown";
const tracking = (value: unknown) => value === "time" || value === "reps";

function validDose(value: Data) {
  return (value.weight === null || number(value.weight, maxLoad(value.unit)))
    && (value.reps === null || count(value.reps, 1000, 0))
    && (value.durationSeconds === null || count(value.durationSeconds, 86400, 0))
    && !!readEquipment(value.completed === false && value.basis === "split" && value.rightReps == null
      ? { ...value, rightReps: 1 } : value, value.durationSeconds != null);
}

export function validBackupEntry(value: unknown): value is Data & { id: string } {
  return record(value) && required(value.id, 80) && validDose(value) && typeof value.completed === "boolean"
    && (value.actualSeconds === undefined || (value.completed && typeof value.durationSeconds === "number" &&
      count(value.actualSeconds, value.durationSeconds - 1)))
    && (value.plannedSeconds === undefined || (value.completed && typeof value.durationSeconds === "number" &&
      count(value.plannedSeconds, 86400, value.durationSeconds + 1)));
}

export function validBackupExercise(value: unknown): boolean {
  return record(value) && required(value.name, 50) && optional(value.exerciseId, 100)
    && count(value.sets, 100) && (value.weight === null || number(value.weight, 1000))
    && count(value.reps, 1000) && phase(value.phase) && optional(value.note) && optional(value.sessionNote)
    && (value.entries === undefined || (Array.isArray(value.entries) && value.entries.length <= 100 && value.entries.every(validBackupEntry)));
}

function validMovement(item: unknown): item is Data {
  return record(item) && required(item.exerciseId, 100) && required(item.exerciseName, 50)
    && parts.has(item.bodyPart) && tracking(item.tracking) && count(item.restSeconds, 3600, 0)
    && phase(item.phase) && optional(item.note);
}

export function validBackupWorkout(value: unknown): boolean {
  if (!record(value) || !date(value.startedAt) || !date(value.updatedAt) || !date(value.workoutDate)
    || !/^\d{4}-\d{2}-\d{2}$/.test(String(value.workoutDate))
    || (value.trainingStartedAt != null && !date(value.trainingStartedAt))
    || !optional(value.activeItemKey) || !optional(value.checkoutRequestId)
    || !Array.isArray(value.items) || value.items.length > 20) return false;
  const ids = new Set<string>();
  return value.items.every(item => validMovement(item) && optional(item.sessionNote) && optional(item.instanceId)
    && optional(item.templateName) && optional(item.templateId) && Array.isArray(item.entries)
    && item.entries.length > 0 && item.entries.length <= 100 && item.entries.every((entry: unknown) => {
      if (!validBackupEntry(entry) || ids.has(entry.id)) return false;
      ids.add(entry.id);
      return true;
    }));
}

export function validBackupTemplate(value: unknown): boolean {
  return record(value) && required(value.id) && required(value.name, 40) && date(value.createdAt) && date(value.updatedAt)
    && !value.builtIn && optional(value.description, 1000) && optional(value.durationLabel)
    && optional(value.equipmentNote, 1000) && phase(value.kind)
    && (value.guidance === undefined || (Array.isArray(value.guidance) && value.guidance.every(line => text(line, 1000))))
    && (value.companionIds === undefined || (Array.isArray(value.companionIds) && value.companionIds.every(id => text(id))))
    && Array.isArray(value.items) && value.items.length > 0 && value.items.length <= 20
    && value.items.every(item => validMovement(item) && count(item.sets, 20) && validDose(item)
      && (item.entries === undefined || (Array.isArray(item.entries) && item.entries.length === item.sets
        && item.entries.every((entry: unknown) => record(entry) && validDose(entry)
          && (item.tracking === "time" ? count(entry.durationSeconds, 86400) : count(entry.reps, 1000))))));
}

export function validBackupCustom(value: unknown): boolean {
  return record(value) && required(value.id) && required(value.name, 50) && parts.has(value.bodyPart)
    && tracking(value.tracking) && (value.recording === undefined || validRecording(value.recording, value.tracking === "time")) && count(value.restSeconds, 3600, 0) && date(value.createdAt);
}
