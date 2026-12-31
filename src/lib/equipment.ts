import { exercises } from "../data/exercises";
import type { Recording, SetDose } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { weightLabel } from "./weightLabel";
import { readCardio } from "./cardio";

const equipmentById = new Map(exercises.map(exercise => [exercise.id, exercise.equipment]));
export function equipmentFor(id?: string) {
  return id ? equipmentById.get(canonicalExerciseId(id)) : undefined;
}

export const recordingNames = {
  weight: "一般負重", bodyweight: "自重", assisted: "輔助減重", added: "自重加重",
} satisfies Record<Recording, string>;

export function assistedMachine(id?: string, name = "") {
  if (equipmentFor(id) === "輔助引體機") return true;
  if (/彈力帶|弹力带|band|無輔助|無助力|unassisted/i.test(name)) return false;
  return /輔助|辅助|助力|減重|減力|assisted|gravitron|器械式引體/i.test(name)
    && /引體|引体|雙槓|双杠|撐體|臂屈伸|pull[ -]?up|chin[ -]?up|dip|gravitron/i.test(name);
}

export function recordingFor(entry: Pick<SetDose, "weight" | "recording">, id?: string, name?: string): Recording {
  if (entry.recording) return entry.recording;
  if (assistedMachine(id, name)) return "assisted";
  if (["徒手", "瑜珈墊", "單槓"].includes(equipmentFor(id) ?? "")) return entry.weight ? "added" : "bodyweight";
  return "weight";
}

export function loadLabel(entry: Pick<SetDose, "weight" | "recording">, id?: string, name?: string) {
  const style = recordingFor(entry, id, name);
  if (style === "assisted") return weightLabel(entry.weight, "輔助引體機");
  if (style === "bodyweight" && entry.weight == null) return "自重";
  if (style === "added") return entry.weight == null ? "加重未填" : "加重 +" + entry.weight + " kg";
  return weightLabel(entry.weight, entry.recording ? undefined : equipmentFor(id));
}

export function readEquipment(data: Record<string, unknown>, timed: boolean) {
  const metrics = readCardio(data, timed);
  if (!metrics) return null;
  const recording = data.recording;
  if (recording === undefined) return metrics;
  if (timed || typeof recording !== "string" || !Object.hasOwn(recordingNames, recording) ||
      (recording === "bodyweight" && data.weight != null && data.weight !== 0)) return null;
  return { ...metrics, recording: recording as Recording };
}
