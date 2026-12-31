import { GripVertical, BookOpen, ChevronDown, Plus, Trash2, ArrowRightLeft } from "lucide-react";
import { usePlanDrag } from "./usePlanDrag";
import type { WorkoutDraft } from "../types";
import { exercises } from "../data/exercises";
import { TrainingSheet } from "./TrainingSheet";
import { useState } from "react";
import { itemKey, phaseLabels, unfinishedMovement } from "../lib/workoutPlan";
import { SaveWorkoutTemplate } from "./SaveWorkoutTemplate";
import { describeSet } from "../lib/recordDisplay";
import { isCardioSequence, singlePlanName } from "../lib/cardio";

export function WorkoutPlanSheet({ workout, stale, onClose, onStart, onGuide, onChange, onBrowse, onCheckout, onSave, onAi, onStale, onReplace }: {
  onStale: () => void; onReplace: (id: string) => void;
  onAi: () => void;
  onSave: (name: string) => Promise<void>;
  workout: WorkoutDraft; stale: boolean; onClose: () => void; onStart: (id: string) => void;
  onGuide: (id: string) => void; onChange: (workout: WorkoutDraft) => boolean; onBrowse: () => void; onCheckout: () => void;
}) {
  const [removed, setRemoved] = useState<WorkoutDraft | null>(null);
  const [expandedKey, setExpandedKey] = useState<string>();
  const total = workout.items.reduce((sum, item) => sum + item.entries.length, 0);
  const completed = workout.items.reduce((sum, item) => sum + item.entries.filter(entry => entry.completed).length, 0);
  const move = (index: number, target: number) => {
    if (target < 0 || target >= workout.items.length) return;
    setRemoved(null);
    const items = [...workout.items];
    items.splice(target, 0, ...items.splice(index, 1));
    onChange({ ...workout, items, updatedAt: new Date().toISOString() });
  };
  const { drag, handleProps } = usePlanDrag(move);
  return <TrainingSheet title="今日課表" onClose={onClose} className="workout-plan-sheet">
    <p className="sheet-meta">{workout.workoutDate} · {isCardioSequence(workout.items) ? `已完成 ${completed} / ${total} 段` : `${workout.items.length} 個動作 · ${completed} / ${total} 組完成`}</p>
    {stale ? <p className="sheet-warning">這是前次未完成的訓練。<button onClick={onStale}>處理跨日訓練</button></p> : null}
    <div className="training-sheet__body">
      <div className="plan-tools">
        <small>點名稱前往，長按把手排序<span>，或按 Alt ＋ ↑ ↓</span></small>
        <button className="plan-add" disabled={stale} onClick={() => { setRemoved(null); onAi(); }}>請 AI 設計課表</button>
      </div>
      {removed ? <button className="plan-add" onClick={() => { onChange(removed); setRemoved(null); }}>復原剛才移除的動作</button> : null}
      {!workout.items.length ? <p className="sheet-empty">還沒有動作，從動作庫或課表加入即可開始。</p> : workout.items.map((item, index) => {
        const key = itemKey(item);
        const expanded = expandedKey === key;
        const count = item.entries.length;
        const done = item.entries.filter(e => e.completed).length;
        const descriptions = item.entries.map(entry => describeSet(entry, item.exerciseId, item.note, item.exerciseName));
        const sameDose = descriptions.every(d => d === descriptions[0]);
        const summary = [
          phaseLabels[item.phase ?? "main"],
          done === count ? "已完成" : done ? done + " / " + count + " 組完成" : count > 1 ? count + " 組" : "",
          sameDose ? descriptions[0] : "各組不同",
        ].filter(Boolean).join(" · ");
        return <section className={`plan-exercise${drag?.from === index ? " is-dragging" : ""}${drag?.to === index ? " is-drop-target" : ""}`} key={key}>
          <header>
            <button className="plan-drag-handle" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" disabled={stale}
              aria-label={"拖曳排序" + item.exerciseName} {...handleProps(index)}><GripVertical size={20} /></button>
            <div className="plan-exercise__title">
              <h3><button onClick={() => onStart(key)} disabled={stale} aria-describedby={"plan-dose-" + index}>
                <span>{String(index + 1).padStart(2, "0")}</span>{item.exerciseName}<span className="sr-only">，前往此動作</span>
              </button></h3>
              <p id={"plan-dose-" + index}>{summary}</p>
            </div>
            <button className="plan-details-trigger" aria-expanded={expanded} aria-controls={"plan-details-" + index}
              aria-label={"第 " + (index + 1) + " 項" + item.exerciseName + "的組數與操作"}
              onClick={() => setExpandedKey(expanded ? undefined : key)}><ChevronDown size={19} /></button>
          </header>
          <div id={"plan-details-" + index} hidden={!expanded}>
            {item.note && <p className="training-context-note">{item.note}</p>}
            <ul>{item.entries.map((entry, i) => <li key={entry.id} data-completed={entry.completed}>
              <span>第 {i + 1} 組</span><span>{descriptions[i]}</span><span>{entry.completed ? "已完成" : "待完成"}</span>
            </li>)}</ul>
            <div className="plan-exercise__actions">
              {exercises.some(exercise => exercise.id === item.exerciseId)
                ? <button onClick={() => onGuide(item.exerciseId)} aria-label={"查看" + item.exerciseName + "指引"}><BookOpen size={17} />指引</button>
                : <small>自訂動作</small>}
              {done < count && <button disabled={stale} onClick={() => { setRemoved(null); onReplace(key); }}><ArrowRightLeft size={16} />替換動作</button>}
              <button disabled={stale} aria-label={"移除" + item.exerciseName} onClick={() => {
                setRemoved(workout);
                setExpandedKey(undefined);
                onChange({ ...workout, items: workout.items.filter(other => itemKey(other) !== key), updatedAt: new Date().toISOString() });
              }}><Trash2 size={17} />移除</button>
            </div>
          </div>
        </section>;
      })}
      <button className="plan-add" disabled={stale} onClick={onBrowse}><Plus size={18} />新增動作</button>
      {workout.items.length ? <SaveWorkoutTemplate key={singlePlanName(workout.items)} initialName={singlePlanName(workout.items)} onSave={onSave} /> : null}
    </div>
    <footer className="training-sheet__footer"><button className="primary-button" disabled={stale || !workout.items.length} onClick={() => onStart(itemKey(unfinishedMovement(workout.items, workout.activeItemKey) ?? workout.items[0]))}>{completed || workout.trainingStartedAt ? "繼續訓練" : "開始訓練"}</button>{completed > 0 ? <button onClick={onCheckout}>儲存已完成組數</button> : null}</footer>
  </TrainingSheet>;
}
