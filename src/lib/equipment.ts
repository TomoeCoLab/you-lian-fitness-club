import { exercises } from "../data/exercises";
import type { EquipmentSettings, LoadBasis, Recording, SetDose, WeightUnit } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { weightLabel } from "./weightLabel";
import { readCardio, timedFields, timedRecording } from "./cardio";

const equipmentById = new Map(exercises.map(exercise => [exercise.id, exercise.equipment]));
export function equipmentFor(id?: string) {
  return id ? equipmentById.get(canonicalExerciseId(id)) : undefined;
}

export const recordingNames: Record<Recording, string> = {
  weight: "一般負重", bodyweight: "自重", assisted: "輔助減重", added: "自重加重", level: "阻力等級", assistedLevel: "輔助等級",
  time: "計時", loadedTime: "負重計時", treadmill: "跑步機", bike: "飛輪／單車", elliptical: "橢圓機",
  stairs: "階梯機", rower: "划船機", distance: "距離與時間",
};
export const basisNames: Record<LoadBasis, string> = {
  total: "總重", perHand: "每手各一顆", single: "單顆共持", eachSide: "每側各做",
  left: "只做左側", right: "只做右側", split: "左右分開",
};
export function validRecording(value: unknown, timed: boolean): value is Recording {
  return typeof value === "string" && Object.hasOwn(recordingNames, value) && Object.hasOwn(timedFields, value) === timed;
}
export function recordingOptions(timed: boolean) {
  return (Object.keys(recordingNames) as Recording[]).filter(r => validRecording(r, timed));
}
export const isLevel = (mode: Recording) => mode === "level" || mode === "assistedLevel";
export const isAssisted = (mode: Recording) => mode === "assisted" || mode === "assistedLevel";
export const supportsBasis = (mode: Recording) => mode === "weight" || mode === "added";
export const round = (n: number, decimals = 2) => Number(n.toFixed(decimals));
export const maxLoad = (unit?: unknown) => unit === "lb" ? 2204.623 : 1000;
export const kilograms = (n: number, unit?: WeightUnit) => unit === "lb" ? round(n * 0.45359237, 5) : n;
export const convert = (n: number, from: WeightUnit, to: WeightUnit) =>
  from === to ? n : round(to === "lb" ? n / 0.45359237 : n * 0.45359237, 3);
export const legacyWeight = (entry: Pick<SetDose, "weight" | "unit">) =>
  entry.weight == null ? null : Math.min(1000, round(kilograms(entry.weight, entry.unit), 3));

export function assistedMachine(id?: string, name = "") {
  if (equipmentFor(id) === "輔助引體機") return true;
  if (/彈力帶|弹力带|band|無輔助|無助力|unassisted/i.test(name)) return false;
  return /輔助|辅助|助力|減重|減力|assisted|gravitron|(?:器械|機械)式引體/i.test(name)
    && /引體|引体|雙槓|双杠|撐體|臂屈伸|pull[ -]?up|chin[ -]?up|dip|gravitron/i.test(name);
}

type Load = EquipmentSettings & Pick<SetDose, "weight" | "level"> & Partial<SetDose>;
export function recordingFor(entry: Load, id?: string, name = ""): Recording {
  if (entry.recording) return entry.recording;
  if (entry.durationSeconds != null) return timedRecording(name, entry);
  if (assistedMachine(id, name)) return "assisted";
  if (entry.weight == null && /彈力帶|弹力带|band/i.test(name) && /引體|雙槓|助力|輔助|assisted/i.test(name)) return "assistedLevel";
  if (["徒手", "瑜珈墊", "單槓"].includes(equipmentFor(id) ?? "") || /^(?:徒手)?(?:引體向上|雙槓撐體|pull[ -]?up|chin[ -]?up|dip)s?$/i.test(name))
    return entry.weight ? "added" : "bodyweight";
  return "weight";
}

export function defaultBasis(id: string): LoadBasis | undefined {
  if (equipmentFor(id) === "壺鈴") return "single";
  if (equipmentFor(id) !== "啞鈴") return undefined;
  if (["dumbbell-row", "single-arm-dumbbell-kickback", "dumbbell-concentration-curl", "seated-dumbbell-wrist-curl", "seated-reverse-wrist-curl"].includes(id)) return "eachSide";
  return ["dumbbell-squat", "dumbbell-overhead-triceps-extension", "dumbbell-pullover", "seated-dumbbell-overhead-extension", "dumbbell-sumo-squat"].includes(canonicalExerciseId(id)) ? "single" : "perHand";
}

export function loadLabel(entry: Load, id?: string, name?: string) {
  const style = recordingFor(entry, id, name), unit = entry.unit ?? "kg";
  if (isLevel(style)) {
    const title = style === "assistedLevel" ? "輔助" : "阻力";
    return title + (entry.level == null ? "等級未填" : " " + entry.level + " 級");
  }
  if (style === "assisted") return weightLabel(entry.weight, "輔助引體機").replace("kg", unit);
  if (style === "bodyweight" && entry.weight == null) return "自重";
  const prefix = entry.basis === "perHand" ? "每手 " : entry.basis === "single" ? "單顆 " :
    entry.basis === "eachSide" ? "每側 " : entry.basis === "left" ? "左 " : entry.basis === "right" ? "右 " :
    entry.basis === "total" ? "總重 " : "";
  if (style === "added") return prefix + (entry.weight == null ? "加重未填" : "加重 +" + entry.weight + " " + unit);
  return prefix + weightLabel(entry.weight, entry.recording ? undefined : equipmentFor(id)).replace("kg", unit);
}

export function repetitions(set: Pick<SetDose, "basis" | "reps" | "rightReps">) {
  const left = set.reps ?? 0;
  return set.basis === "split" ? left + (set.rightReps ?? 0) : set.basis === "eachSide" ? left * 2 : left;
}

export function comparisonGroup(entry: SetDose, id?: string, name?: string) {
  return [recordingFor(entry, id, name), entry.basis ?? "unspecified", entry.machineId ?? "default"].join(":");
}

// The API, template importer and backup validator accept the same fields. Do not
// copy free-form input, device settings or machine nicknames into shared records.
export function readEquipment(data: Record<string, unknown>, timed: boolean): Partial<SetDose> | null {
  const mode = data.recording;
  if (mode !== undefined && !validRecording(mode, timed)) return null;
  const metrics = readCardio(data, timed);
  if (!metrics) return null;
  const extras: Partial<SetDose> = { ...metrics };
  if (mode !== undefined) extras.recording = mode;
  if (mode && (mode === "bodyweight" || isLevel(mode)) && data.weight != null && !(mode === "bodyweight" && data.weight === 0)) return null;
  if (data.unit !== undefined) {
    if ((data.unit !== "lb" && data.unit !== "kg") || (mode && (mode === "bodyweight" || isLevel(mode)))) return null;
    extras.unit = data.unit;
  }
  if (data.machineId !== undefined) {
    if (typeof data.machineId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.machineId)) return null;
    extras.machineId = data.machineId;
  }
  if (data.basis !== undefined) {
    if (timed || (mode && !supportsBasis(mode)) || typeof data.basis !== "string" || !Object.hasOwn(basisNames, data.basis)) return null;
    extras.basis = data.basis as LoadBasis;
  }
  if (data.basis === "split") {
    const { rightWeight, rightReps } = data;
    if (typeof rightReps !== "number" || !Number.isInteger(rightReps) || rightReps < 1 || rightReps > 1000) return null;
    if (rightWeight != null && (typeof rightWeight !== "number" || !Number.isFinite(rightWeight) || rightWeight < 0 || rightWeight > maxLoad(data.unit))) return null;
    extras.rightReps = rightReps;
    extras.rightWeight = rightWeight ?? null;
  } else if (data.rightReps != null || data.rightWeight != null) return null;
  return extras;
}

export function comparableLoad(entry: SetDose, mode: Recording): number | null {
  if (isLevel(mode)) return entry.level ?? null;
  if (mode === "bodyweight" || entry.weight == null) return null;
  return round(kilograms(entry.weight, entry.unit), 3);
}

// Compatibility keys intentionally omit the display unit. Real masses can be
// converted. Different machines, assistance modes and counting conventions cannot.
export function sameSetup(entry: SetDose, profile: EquipmentSettings, id?: string, name?: string) {
  return entry.machineId === profile.machineId && (!profile.recording || recordingFor(entry, id, name) === profile.recording) &&
    (!profile.basis || entry.basis === profile.basis);
}
