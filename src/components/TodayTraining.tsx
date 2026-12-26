import { ArrowRight, ListChecks, Play, CalendarClock, ChevronRight } from "lucide-react";
import type { WorkoutDraft, WorkoutTemplate } from "../types";
import { builtInWorkoutTemplates, preparationRoutines } from "../data/workoutTemplates";
import { loadProgramPreferences, programForDay } from "../lib/programPreferences";
import { isCardioSequence, planDescription, singlePlanName } from "../lib/cardio";
import { unfinishedMovement } from "../lib/workoutPlan";

type Props = {
  storageScope: string; workout: WorkoutDraft; templates: WorkoutTemplate[]; today: string;
  onBegin: (template?: WorkoutTemplate) => void;
  onGuide: (launch?: string) => void;
  loading: boolean; failed: boolean;
};

export function TodayTraining({ workout, templates, storageScope, today, onBegin, onGuide, loading, failed }: Props) {
  const planned = loading || failed ? null : programForDay(today, loadProgramPreferences(storageScope), [...builtInWorkoutTemplates, ...preparationRoutines, ...templates]);
  const active = !!workout.items.length;
  const stale = active && workout.workoutDate !== today;
  const entries = workout.items.flatMap(m => m.entries);
  const complete = entries.filter(e => e.completed).length;
  const next = unfinishedMovement(workout.items, workout.activeItemKey);
  const title = active ? singlePlanName(workout.items) || next?.exerciseName || "今日課表" : planned?.template.name;
  const segmented = isCardioSequence(workout.items);
  const nextEntry = next?.entries.find(entry => !entry.completed);
  const progress = segmented
    ? `已完成 ${complete} / ${entries.length} 段${nextEntry ? " · 從第 " + (entries.indexOf(nextEntry) + 1) + " 段開始" : ""}`
    : `已完成 ${complete} / ${entries.length} 組` + (next
      ? ` · 第 ${workout.items.indexOf(next) + 1} / ${workout.items.length} 項` + (title === next.exerciseName ? "" : " " + next.exerciseName)
      : "");
  const label = stale ? "處理跨日訓練" : active && !next ? "儲存並打卡"
    : active && (workout.trainingStartedAt || complete) ? "繼續訓練" : "開始訓練";
  return <section className="today-training" aria-label="今日訓練">
    {title ? <>
      <div className="today-context">
        <span>{active ? stale ? workout.workoutDate + " · 未完成" : "今日課表" : planned?.label}</span>
        <h2>{title}</h2>
        <p>{active ? progress
          : planned?.template.durationLabel ?? planDescription(planned!.template.items)}</p>
      </div>
      <div className="today-buttons">
        <button className="primary-button" onClick={() => onBegin(active ? undefined : planned?.template)}><Play size={17} />{label}</button>
        <button onClick={() => onGuide(active ? "plan" : undefined)}><ListChecks size={17} />{active ? "查看課表" : "挑選其他課表"}</button>
      </div>
    </> : <>
      <div className="today-context">
        <h2>今天想怎麼練？</h2>
        <p>從一個動作開始，或挑一張完整課表。</p>
      </div>
      <div className="today-buttons">
        <button className="primary-button" onClick={() => onGuide()}>挑選課表與動作<ArrowRight size={17} /></button>
        <button onClick={() => onGuide("library")}><CalendarClock size={17} />安排這一週</button>
      </div>
    </>}
    <div className="home-categories">
      {([["居家肌力", "居家肌力"], ["核心控制", "核心活動"], ["溫和活動", "舒緩伸展"]] as const).map(([name, category]) =>
        <button key={name} onClick={() => onGuide("category:" + category)}>{name}<ChevronRight size={15} /></button>)}
    </div>
  </section>;
}
