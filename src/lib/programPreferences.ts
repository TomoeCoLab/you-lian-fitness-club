import { canonicalTemplateId } from "../data/curatedTemplates";
import type { WorkoutTemplate } from "../types";
import { dateFromKey } from "./date";

export type ProgramPreferences = { favorites: string[]; recent: string[]; week: string[] };
const key = (scope: string) => `you-lian:program-preferences:v1:${scope}`;

export function loadProgramPreferences(scope: string): ProgramPreferences {
  try {
    const data = JSON.parse(localStorage.getItem(key(scope)) ?? "null");
    const ids = (values: unknown): string[] => Array.isArray(values)
      ? [...new Set(values.filter((id): id is string => typeof id === "string").map(canonicalTemplateId))] : [];
    return {
      favorites: ids(data?.favorites),
      recent: ids(data?.recent),
      week: Array.isArray(data?.week) && data.week.length === 7
        ? data.week.map((id: unknown) => typeof id === "string" ? canonicalTemplateId(id) : "") : Array(7).fill(""),
    };
  } catch { return { favorites: [], recent: [], week: Array(7).fill("") }; }
}

export function storeProgramPreferences(scope: string, preferences: ProgramPreferences) {
  localStorage.setItem(key(scope), JSON.stringify(preferences));
}

export function rememberProgram(scope: string, id: string) {
  const current = loadProgramPreferences(scope);
  storeProgramPreferences(scope, { ...current, recent: [id, ...current.recent.filter(value => value !== id)].slice(0, 4) });
}

export function programForDay(date: string, data: ProgramPreferences, templates: WorkoutTemplate[]) {
  const scheduledId = data.week[(dateFromKey(date).getDay() + 6) % 7];
  const scheduled = templates.find(t => t.id === scheduledId && t.items.length);
  if (scheduled) return { template: scheduled, label: "今天的安排" };
  for (const id of data.recent) {
    const recent = templates.find(t => t.id === id && t.items.length);
    if (recent) return { template: recent, label: "最近使用" };
  }
  return null;
}
