import type { Checkin, GuideExercise } from "../types";
import { canonicalExerciseId } from "./exerciseGuidance";
import { loadLabel, recordingFor } from "./equipment";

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
): Array<Pick<import("../types").ExerciseSetEntry, "weight" | "reps" | "durationSeconds">> | null {
  const canonicalId = canonicalExerciseId(exerciseId);
  const legacyNameMatch = canonicalId === "dumbbell-overhead-triceps-extension" && exerciseName === "啞鈴過頭三頭肌伸展";
  const latestFirst = [...checkins].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  for (const checkin of latestFirst) {
    const logged = checkin.exercises.find((entry) => {
      if ((entry.phase ?? "main") !== phase) return false;
      if (entry.exerciseId) return canonicalExerciseId(entry.exerciseId) === canonicalId;
      return entry.name === exerciseName || legacyNameMatch && entry.name === "啞鈴三頭伸展";
    });
    if (!logged) continue;
    if (logged.entries !== undefined) {
      const completed = logged.entries.filter((entry) => entry.completed);
      if (completed.length > 0) return completed.map(({ weight, reps, durationSeconds }) => ({ weight, reps, durationSeconds }));
      continue;
    }
    return Array.from({ length: Math.min(logged.sets, 100) }, () => ({ weight: logged.weight, reps: logged.reps, durationSeconds: null }));
  }
  return null;
}

export function progressSuggestion(exercise: GuideExercise, checkins: Checkin[]): { title: string; detail: string; meta: string } {
  const latest = exerciseHistory(exercise, checkins).find(session => session.sets.length > 0);
  if (!latest) return { title: "先從舒服、可控制的份量開始", detail: exercise.recommendation.load, meta: "課表份量優先；單獨練習參考不是必須達成的目標。" };
  if (exercise.tracking === "time") {
    const seconds = Math.max(0, ...latest.sets.map(set => set.durationSeconds ?? 0));
    return { title: "依今天狀態維持或減量", detail: "計時包含熱身、伸展與核心練習，不會自動要求加秒。舒服幅度、穩定姿勢與自然呼吸優先。", meta: `最近 ${latest.date} · ${latest.sets.length} 組${seconds ? ` · 最長 ${seconds} 秒` : " · 舊紀錄未保存秒數"}` };
  }
  // Weight and repetitions must come from the same completed set.
  const mode = recordingFor(latest.sets[0], exercise.id);
  const comparable = latest.sets.filter(s => recordingFor(s, exercise.id) === mode && s.weight != null);
  const best = comparable.sort((a, b) => (mode === "assisted" ? -1 : 1) * (b.weight! - a.weight!) ||
    (b.reps ?? 0) - (a.reps ?? 0))[0] ?? latest.sets[0];
  return { title: "先穩定完成，不自動加重", detail: mode === "assisted"
    ? "這裡記錄的是輔助重量：輔助越大通常越容易，不以公斤增加代表進步。"
    : "確認所有組都能控制、沒有不適並保留餘力，再依器材最小增量調整；單次最佳組不代表已適合加重。",
    meta: `最近 ${latest.date} · 實際一組：${loadLabel(best, exercise.id)} × ${best.reps ?? "—"} 次` };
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
