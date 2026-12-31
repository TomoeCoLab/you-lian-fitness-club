import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useState } from "react";
import { ClubPhoto } from "./ClubPhoto";
import { BrushTitle } from "./BrushTitle";
import { TrainingSheet } from "./TrainingSheet";
import type { WorkoutDraft, WorkoutTemplate } from "../types";
import { builtInWorkoutTemplates, preparationRoutines } from "../data/workoutTemplates";
import { loadProgramPreferences, programForDay } from "../lib/programPreferences";
import { isCardioSequence, planDescription, singlePlanName } from "../lib/cardio";
import { unfinishedMovement } from "../lib/workoutPlan";

type Props = {
  storageScope: string; workout: WorkoutDraft; templates: WorkoutTemplate[]; today: string;
  sessionsToday: number; onCheckin: () => void; onShowToday: () => void;
  onBegin: (template?: WorkoutTemplate) => void;
  onGuide: (launch?: string) => void;
  loading: boolean; failed: boolean;
};

export function TodayTraining({ workout, templates, storageScope, today, sessionsToday, onCheckin, onShowToday, onBegin, onGuide, loading, failed }: Props) {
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
  const [open, setOpen] = useState(false);
  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };
  const heading = title ? label : "今天想怎麼練？";
  return <>
    <section className="today-training" aria-label="今日訓練">
      <h1>
        <span className="sr-only">訓練日曆</span>
        <button className="ink-title" aria-label={heading} aria-haspopup={title ? undefined : "dialog"}
          onClick={() => title ? onBegin(active ? undefined : planned?.template) : setOpen(true)}>
          <BrushTitle text={heading} />
        </button>
      </h1>
      {title ? <div className="today-context">
        <button className="today-plan" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <span>{active ? stale ? workout.workoutDate + " · 未完成" : "今日課表" : planned?.label}</span>
          <strong>{title}</strong>
          <small>{active ? progress : planned?.template.durationLabel ?? planDescription(planned!.template.items)}</small>
          <ChevronRight size={19} />
        </button>
      </div> : sessionsToday > 0 && <button onClick={onShowToday} className="today-recap">
        查看今天的 {sessionsToday} 場訓練<ChevronRight size={16} />
      </button>}
    </section>
    {open && <TrainingSheet title="今天的訓練" className="day-index" onClose={() => setOpen(false)}>
      <div className="training-sheet__body">
        <div className="day-index__choices">
          <ClubPhoto name="plate" sizes="(max-width: 760px) 25vw, 165px" />
          <div>
            {active && <button onClick={() => choose(() => onGuide("plan"))}>查看今日課表<ArrowUpRight /></button>}
            <button onClick={() => choose(() => onGuide())}>自己選動作<ArrowUpRight /></button>
            <button onClick={() => choose(() => onGuide("category:全部"))}>從課表開始<ArrowUpRight /></button>
            <button onClick={() => choose(onCheckin)}>練完了，來打卡<ArrowUpRight /></button>
          </div>
        </div>
        <div className="home-categories">
          <button onClick={() => choose(() => onGuide("library"))}>安排這一週<ChevronRight size={15} /></button>
          {([["居家肌力", "居家肌力"], ["核心控制", "核心活動"], ["溫和活動", "舒緩伸展"]] as const).map(([name, category]) =>
            <button key={name} onClick={() => choose(() => onGuide("category:" + category))}>{name}<ChevronRight size={15} /></button>)}
        </div>
      </div>
    </TrainingSheet>}
  </>;
}
