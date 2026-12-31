import type { Checkin, EquipmentSettings, GuideExercise, SetDose } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { describeSet } from "./recordDisplay";
import { comparableLoad, comparisonGroup, isAssisted, recordingFor, sameSetup } from "./equipment";

export function exerciseHistory(exercise: GuideExercise, checkins: Checkin[]) {
  return [...checkins].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .flatMap(checkin => checkin.exercises.filter(entry => entry.exerciseId ? canonicalExerciseId(entry.exerciseId) === canonicalExerciseId(exercise.id) : entry.name === exercise.name || canonicalExerciseId(exercise.id) === "dumbbell-overhead-triceps-extension" && entry.name === "啞鈴三頭伸展").map(entry => ({
      date: checkin.date,
      sets: entry.entries ? entry.entries.filter(set => set.completed) : [{ weight: entry.weight, reps: entry.reps, durationSeconds: null, completed: true }],
    })));
}

export function latestExerciseSetEntries(
  exerciseId: string,
  exerciseName: string,
  phase: "warmup" | "main" | "cooldown" = "main",
  checkins: Checkin[],
  profile?: EquipmentSettings,
): SetDose[] | null {
  const canonicalId = canonicalExerciseId(exerciseId);
  const legacyNameMatch = canonicalId === "dumbbell-overhead-triceps-extension" && exerciseName === "啞鈴過頭三頭肌伸展";
  const latestFirst = [...checkins].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  for (const checkin of latestFirst) {
    const matches = checkin.exercises.filter((entry) => {
      if ((entry.phase ?? "main") !== phase) return false;
      if (entry.exerciseId) return canonicalExerciseId(entry.exerciseId) === canonicalId;
      return entry.name === exerciseName || legacyNameMatch && entry.name === "啞鈴三頭伸展";
    });
    for (const logged of matches) {
      if (logged.entries !== undefined) {
        const completed = logged.entries.filter((entry) => entry.completed && (!profile || sameSetup(entry, profile, exerciseId, exerciseName)));
        if (completed.length > 0) return completed.map(({ id: _id, completed: _done, plannedSeconds, actualSeconds: _actual, ...set }) => ({ ...set, durationSeconds: plannedSeconds ?? set.durationSeconds }));
        continue;
      }
      if (profile?.machineId || profile?.basis) continue;
      return Array.from({ length: Math.min(logged.sets, 100) }, () => ({ weight: logged.weight, reps: logged.reps, durationSeconds: null }));
    }
  }
  return null;
}

export function progressSuggestion(exercise: GuideExercise, checkins: Checkin[], profile?: EquipmentSettings): { title: string; detail: string; meta: string } {
  const latest = exerciseHistory(exercise, checkins).map(session => ({ ...session, sets: session.sets.filter(s =>
    !profile || sameSetup(s, profile, exercise.id, exercise.name)) })).find(session => session.sets.length > 0);
  if (!latest) return { title: "先從舒服、可控制的份量開始", detail: exercise.recommendation.load, meta: "課表份量優先；單獨練習參考不是必須達成的目標。" };
  if (exercise.tracking === "time") {
    const seconds = Math.max(0, ...latest.sets.map(set => set.durationSeconds ?? 0));
    return { title: "依今天狀態維持或減量", detail: "計時包含熱身、伸展與核心練習，不會自動要求加秒。舒服幅度、穩定姿勢與自然呼吸優先。", meta: `最近 ${latest.date} · ${latest.sets.length} 組${seconds ? ` · 最長 ${seconds} 秒` : " · 舊紀錄未保存秒數"}` };
  }
  // Weight and repetitions must come from the same completed set.
  const mode = recordingFor(latest.sets[0], exercise.id);
  const key = comparisonGroup(latest.sets[0], exercise.id);
  const comparable = latest.sets.filter(s => comparisonGroup(s, exercise.id) === key && comparableLoad(s, mode) != null);
  const best = comparable.sort((a, b) => (isAssisted(mode) ? -1 : 1) * (comparableLoad(b, mode)! - comparableLoad(a, mode)!) ||
    (b.reps ?? 0) - (a.reps ?? 0))[0] ?? latest.sets[0];
  return { title: "先穩定完成，不自動加重", detail: isAssisted(mode)
    ? "在相同機台和次數下，輔助越大通常越省力，請依姿勢穩定度調整。"
    : "確認所有組都能控制、沒有不適並保留餘力，再依器材最小增量調整；單次最佳組不代表已適合加重。",
    meta: `最近 ${latest.date} · 實際一組：${describeSet(best, exercise.id)}` };
}

export function progressOverview(checkins: Checkin[]) {
  const sessionCount = checkins.length;
  const totalSets = checkins.reduce((sum, checkin) => sum + checkin.exercises.reduce((exerciseSum, exercise) => exerciseSum + (exercise.entries ? exercise.entries.filter(entry => entry.completed).length : exercise.sets), 0), 0);
  const totalMinutes = checkins.reduce((sum, checkin) => sum + (checkin.durationMinutes ?? 0), 0);
  const exerciseCounts = new Map<string, number>();
  for (const checkin of checkins) for (const exercise of checkin.exercises) exerciseCounts.set(exercise.name, (exerciseCounts.get(exercise.name) ?? 0) + 1);
  const favorite = [...exerciseCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "尚無資料";
  return { sessionCount, trainingDays: new Set(checkins.map(checkin => checkin.date)).size, totalSets, totalMinutes, favorite };
}
