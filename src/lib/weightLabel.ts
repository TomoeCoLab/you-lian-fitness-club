import type { Equipment } from "../types";

export function weightLabel(weight: number | null | undefined, equipment?: Equipment): string {
  if (equipment === "輔助引體機") return weight == null ? "輔助未填" : weight === 0 ? "無輔助 0 kg" : "輔助 −" + Math.abs(weight) + " kg";
  if (weight != null) return `${weight} kg`;
  if (equipment === "徒手" || equipment === "瑜珈墊" || equipment === "單槓") return "自重";
  if (equipment === "彈力帶") return "阻力見備註";
  return "重量未填";
}
