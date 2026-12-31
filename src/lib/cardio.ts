import type { CardioMetrics, Exercise, SetDose, WorkoutItem, WorkoutTemplateItem } from "../types";

// Optional per-set fields keep v1 JSON and existing templates backwards compatible.
export function readCardio(value: Record<string, unknown>, timed: boolean): CardioMetrics | null {
  const result: CardioMetrics = {};
  for (const key of ["inclinePercent", "speedKmh"] as const) {
    const n = value[key];
    if (n == null) continue;
    if (!timed || typeof n !== "number" || !Number.isFinite(n) ||
      (key === "inclinePercent" ? n < -100 || n > 100 : n < 0 || n > 200)) return null;
    result[key] = n;
  }
  return result;
}

// Legacy free text is a hint. Never write its interpretation back without a user action.
export function metricsFromNote(note?: string): CardioMetrics {
  if (!note) return {};
  const text = note.normalize("NFKC");
  const incline = text.match(/坡度\s*[:：]?\s*([+-]?\d+(?:\.\d+)?)\s*%/u);
  const speed = text.match(/(?:速度|時速|配速)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:km\s*\/\s*h(?:r)?|公里\s*\/\s*(?:小時|時)|公里每小時)/iu);
  return readCardio({
    inclinePercent: incline ? Number(incline[1]) : undefined,
    speedKmh: speed ? Number(speed[1]) : undefined,
  }, true) ?? {};
}

export function hasMetrics(value: CardioMetrics): boolean {
  return value.inclinePercent != null || value.speedKmh != null;
}

export function speedLabel(n: number) {
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

export function metricsLabel(value: CardioMetrics) {
  return [
    value.inclinePercent != null && `坡度 ${value.inclinePercent}%`,
    value.speedKmh != null && `速度 ${speedLabel(value.speedKmh)} km/h`,
  ].filter(Boolean).join(" · ");
}

export function displayMetrics(entry: CardioMetrics, note?: string): CardioMetrics {
  const inferred = metricsFromNote(note);
  const result = { ...inferred, ...entry };
  if (entry.inclinePercent == null && inferred.inclinePercent != null) result.inclinePercent = inferred.inclinePercent;
  if (entry.speedKmh == null && inferred.speedKmh != null) result.speedKmh = inferred.speedKmh;
  return result;
}

export function treadmillSummary(exercises: Pick<Exercise, "name" | "note" | "entries">[]) {
  let meters = 0, climb = 0, seconds = 0, known = 0, slopes = 0, total = 0;
  for (const exercise of exercises) {
    if (!/跑步機|跑步机|treadmill/i.test(exercise.name)) continue;
    for (const entry of exercise.entries ?? []) {
      if (!entry.completed || !entry.durationSeconds) continue;
      total++;
      const { speedKmh, inclinePercent } = displayMetrics(entry, exercise.note);
      if (speedKmh == null) continue;
      const time = entry.actualSeconds ?? entry.durationSeconds;
      const distance = speedKmh * time / 3.6;
      meters += distance;
      seconds += time;
      known++;
      if (inclinePercent != null) {
        climb += distance * Math.max(0, inclinePercent) / 100;
        slopes++;
      }
    }
  }
  if (!known) return "";
  return [
    "估算 " + (meters / 1000).toFixed(2) + " km" + (known < total ? "（" + known + "/" + total + " 段）" : ""),
    slopes > 0 && "爬升 " + Math.round(climb) + " m" + (slopes < known ? "（部分）" : ""),
    meters > 0 && "配速 " + clockLabel(Math.round(seconds * 1000 / meters)) + " /km",
  ].filter(Boolean).join(" · ");
}

export function isCardio(item: Pick<WorkoutItem, "tracking" | "exerciseName" | "entries" | "note">) {
  return item.tracking === "time" && (/跑步機|跑步机|爬坡|飛輪|橢圓機|treadmill/i.test(item.exerciseName)
    || item.entries.some(hasMetrics) || hasMetrics(metricsFromNote(item.note)));
}

export function isCardioSequence(items: WorkoutItem[]) {
  return items.length > 0 && items.every(item => item.exerciseId === items[0].exerciseId && isCardio(item));
}

export function clockLabel(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export function durationLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return [minutes > 0 && minutes + " 分鐘", (seconds % 60 > 0 || !minutes) && (seconds % 60) + " 秒"].filter(Boolean).join(" ");
}

export function templateDoses(item: WorkoutTemplateItem): SetDose[] {
  return item.entries ?? Array.from({ length: item.sets }, () => ({
    weight: item.weight,
    reps: item.tracking === "reps" ? item.reps : null,
    durationSeconds: item.tracking === "time" ? item.durationSeconds : null,
  }));
}

export function planDescription(items: WorkoutTemplateItem[]) {
  const names = [...new Set(items.map(item => item.exerciseName))];
  const doses = items.flatMap(templateDoses);
  if (items.length && items.every(item => item.tracking === "time")) {
    return [names.join("、"), doses.length + " 段", durationLabel(doses.reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0))].join(" · ");
  }
  return names.join(" · ");
}

export function singlePlanName(items: WorkoutItem[]) {
  const first = items[0]?.templateName;
  return first && items.every(item => item.templateName === first) ? first : "";
}
