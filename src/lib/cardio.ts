import type { CardioMetrics, Exercise, Recording, SetDose, TimedRecording, WorkoutItem, WorkoutTemplateItem } from "../types";

export const cardioFields = {
  inclinePercent: ["坡度", "%", -100, 100],
  inclineLevel: ["坡度", "級", 0, 1000],
  speedKmh: ["速度", "km/h", 0, 200],
  speedMph: ["速度", "mph", 0, 124.274],
  level: ["阻力", "級", 0, 1000],
  rpm: ["轉速", "rpm", 0, 400],
  watts: ["功率", "W", 0, 10000],
  distanceMeters: ["距離", "m", 0, 1000000],
  stepsPerMinute: ["步頻", "步/分", 0, 500],
  strokesPerMinute: ["槳頻", "槳/分", 0, 200],
} as const;
export type CardioKey = keyof typeof cardioFields;
const metricKeys = Object.keys(cardioFields) as CardioKey[];
export const timedFields: Record<TimedRecording, CardioKey[]> = {
  time: [], loadedTime: [],
  treadmill: ["inclinePercent", "inclineLevel", "speedKmh", "speedMph", "level"],
  bike: ["level", "rpm", "watts", "distanceMeters"],
  elliptical: ["level", "inclinePercent", "inclineLevel", "rpm", "distanceMeters"],
  stairs: ["level", "stepsPerMinute"],
  rower: ["distanceMeters", "strokesPerMinute", "watts"],
  distance: ["distanceMeters"],
};

export function timedRecording(name: string, entry?: CardioMetrics & { recording?: Recording; weight?: number | null }): TimedRecording {
  if (entry?.recording && Object.hasOwn(timedFields, entry.recording)) return entry.recording as TimedRecording;
  if (/跑步機|跑步机|爬坡|treadmill/i.test(name) || entry?.speedKmh != null || entry?.speedMph != null) return "treadmill";
  if (/飛輪|單車|腳踏車|自行車|bike|cycling|spin bike/i.test(name)) return "bike";
  if (/橢圓|滑步機|elliptical/i.test(name)) return "elliptical";
  if (/階梯|爬梯|樓梯|登階機|登山機|stair|stepper/i.test(name) || entry?.stepsPerMinute != null) return "stairs";
  if (/划船機|划船器|rower|rowing erg/i.test(name) || entry?.strokesPerMinute != null) return "rower";
  if (/路跑|戶外跑|慢跑|健走|戶外走|outdoor run/i.test(name) || entry?.distanceMeters != null) return "distance";
  if (entry?.rpm != null || entry?.watts != null) return "bike";
  if (entry?.inclinePercent != null || entry?.inclineLevel != null || entry?.level != null) return "treadmill";
  return entry?.weight == null ? "time" : "loadedTime";
}

export function readCardio(value: Record<string, unknown>, timed: boolean): CardioMetrics | null {
  const result: CardioMetrics = {};
  const mode = value.recording as TimedRecording | undefined;
  for (const key of metricKeys) {
    const n = value[key];
    if (n == null) continue;
    const [, , min, max] = cardioFields[key];
    if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) return null;
    if (timed ? mode && !timedFields[mode]?.includes(key)
      : key !== "level" || (value.recording !== "level" && value.recording !== "assistedLevel")) return null;
    result[key] = n;
  }
  if (result.speedKmh != null && result.speedMph != null || result.inclineLevel != null && result.inclinePercent != null ||
    result.level != null && (result.speedKmh != null || result.speedMph != null)) return null;
  if (value.metricsSource !== undefined) {
    if (value.metricsSource !== "manual" || !timed) return null;
    result.metricsSource = "manual";
  }
  return result;
}

// Free text is only a fallback for explicitly named quantities with units.
export function metricsFromNote(note?: string): CardioMetrics {
  if (!note) return {};
  const text = note.normalize("NFKC");
  const incline = text.match(/坡度\s*[:：]?\s*([+-]?\d+(?:\.\d+)?)\s*%/u);
  const speed = text.match(/(?:速度|時速|配速)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(km\s*\/\s*h(?:r)?|公里\s*\/\s*(?:小時|時)|公里每小時|mph)(?![a-z])/iu);
  return readCardio({
    inclinePercent: incline ? Number(incline[1]) : undefined,
    [speed?.[2].toLowerCase() === "mph" ? "speedMph" : "speedKmh"]: speed ? Number(speed[1]) : undefined,
  }, true) ?? {};
}

export function hasMetrics(value: CardioMetrics): boolean {
  return metricKeys.some(k => value[k] != null);
}

export function speedLabel(n: number) {
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

export function metricParts(value: CardioMetrics & { recording?: Recording }, seconds?: number | null) {
  const parts: { label: string; value: string; unit: string }[] = metricKeys.flatMap(key => {
    const n = value[key];
    if (n == null) return [];
    const [label, unit] = cardioFields[key];
    return [{ label: key === "level" && value.recording === "treadmill" ? "速度" : label, unit,
      value: key === "speedKmh" || key === "speedMph" ? speedLabel(n) : String(n) }];
  });
  if (seconds && value.stepsPerMinute != null) {
    parts.push({ label: "估算", value: String(Math.round(value.stepsPerMinute * seconds / 60)), unit: "步" });
  }
  if (seconds && value.distanceMeters && (value.recording === "rower" || value.recording === "distance")) {
    const rowing = value.recording === "rower";
    parts.push({ label: "配速", value: clockLabel(Math.round(seconds * (rowing ? 500 : 1000) / value.distanceMeters)), unit: rowing ? "/500 m" : "/km" });
  }
  return parts;
}

export function metricsLabel(value: CardioMetrics & { recording?: Recording }, seconds?: number | null) {
  return metricParts(value, seconds).map(p => p.label + " " + p.value + (p.unit === "%" ? "" : " ") + p.unit).join(" · ");
}

export function displayMetrics(entry: CardioMetrics & { recording?: Recording; actualSeconds?: number }, note?: string) {
  // A distance target belongs to the full interval. Keep it in the draft for undo only.
  if (entry.actualSeconds && entry.distanceMeters != null) return { ...entry, distanceMeters: undefined };
  if (entry.metricsSource === "manual" || entry.recording && entry.recording !== "treadmill") return entry;
  const inferred = metricsFromNote(note);
  const result = { ...entry };
  if (entry.inclinePercent == null && entry.inclineLevel == null && inferred.inclinePercent != null) result.inclinePercent = inferred.inclinePercent;
  if (entry.speedKmh == null && entry.speedMph == null && entry.level == null) {
    if (inferred.speedKmh != null) result.speedKmh = inferred.speedKmh;
    if (inferred.speedMph != null) result.speedMph = inferred.speedMph;
  }
  return result;
}

export function treadmillSummary(exercises: Pick<Exercise, "name" | "note" | "entries">[]) {
  let meters = 0, climb = 0, seconds = 0, known = 0, slopes = 0, total = 0;
  for (const exercise of exercises) {
    for (const entry of exercise.entries ?? []) {
      if (!entry.completed || !entry.durationSeconds || timedRecording(exercise.name, entry) !== "treadmill") continue;
      total++;
      const values = displayMetrics(entry, exercise.note);
      const speed = values.speedKmh ?? (values.speedMph != null ? values.speedMph * 1.609344 : null);
      if (speed == null) continue;
      const time = entry.actualSeconds ?? entry.durationSeconds;
      const distance = speed * time / 3.6;
      meters += distance;
      seconds += time;
      known++;
      if (values.inclinePercent != null) {
        climb += distance * Math.max(0, values.inclinePercent) / 100;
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
  return item.tracking === "time" && item.entries.some(entry =>
    timedFields[timedRecording(item.exerciseName, displayMetrics(entry, item.note))].length > 0);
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
