import type { SetDose } from "../types";
import { kilograms, recordingFor, round } from "./equipment";
import { todayKey } from "./date";

export type Measurement = { date: string; kg: number };
const key = (scope: string) => "you-lian:private-weight:v1:" + scope;
export function validMeasurement(value: Measurement) {
  return !!value && typeof value.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    Number.isFinite(Date.parse(value.date)) && new Date(value.date).toISOString().slice(0, 10) === value.date &&
    value.date <= todayKey() && Number.isFinite(value.kg) && value.kg >= 0.01 && value.kg <= 1000 && value.kg === round(value.kg);
}

export function measurements(scope: string): Measurement[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key(scope)) ?? "[]");
    return Array.isArray(rows) ? rows.filter(validMeasurement).sort((a, b) => b.date.localeCompare(a.date)) : [];
  } catch { return []; }
}

export function updateMass(scope: string, date: string, kg: number | null) {
  const next = measurements(scope).filter(m => m.date !== date);
  if (kg != null) {
    if (!validMeasurement({ date, kg })) throw new Error("請核對日期與體重。");
    next.push({ date, kg: round(kg, 2) });
  }
  if (next.length) localStorage.setItem(key(scope), JSON.stringify(next));
  else localStorage.removeItem(key(scope));
  return measurements(scope);
}

export function massOn(rows: Measurement[], date: string) {
  return rows.filter(m => m.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

// Private screen only. Never write the estimate or measured weight into a set,
// template, AI prompt, notification, shared check-in, or volume calculation.
export function theoreticalLoad(bodyKg: number, set: SetDose, id?: string, name?: string) {
  const mode = recordingFor(set, id, name);
  if (mode === "bodyweight") return bodyKg;
  if (set.weight == null || (mode !== "assisted" && mode !== "added")) return null;
  const load = kilograms(set.weight, set.unit);
  if (mode === "assisted") return bodyKg >= load ? round(bodyKg - load) : null;
  if (set.basis === "split") return null;
  return round(bodyKg + load * (set.basis === "perHand" ? 2 : 1));
}
