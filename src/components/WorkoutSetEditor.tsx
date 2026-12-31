import { canCompleteSet } from "../lib/workoutPlan";
import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import type { ExerciseSetEntry, WorkoutItem } from "../types";
import { loadLabel, recordingFor } from "../lib/equipment";

export function WorkoutSetEditor({ item, disabled, onChange, onComplete, onRemove, onTimer }: {
  onRemove: (id: string) => void;
  onTimer: (entry: ExerciseSetEntry) => void;
  item: WorkoutItem; disabled: boolean;
  onChange: (id: string, patch: Partial<ExerciseSetEntry>) => void;
  onComplete: (entry: ExerciseSetEntry) => void;
}) {
  const [showWeight, setShowWeight] = useState(() => item.entries.some(entry => entry.weight != null));
  const weightVisible = item.tracking !== "time" || showWeight;
  const assisted = recordingFor(item.entries[0], item.exerciseId, item.exerciseName) === "assisted";
  const weightPlaceholder = loadLabel({ weight: null, recording: item.entries[0].recording }, item.exerciseId, item.exerciseName);
  const number = (text: string) => text.trim() === "" ? null : Number(text);
  return <section className={`set-editor${weightVisible ? "" : " set-editor--timed"}`} aria-label="全部組數紀錄">
    {item.tracking === "time" ? <button className="text-action" onClick={() => setShowWeight(value => !value)}>{weightVisible ? "收起負重欄" : "需要記錄負重？"}</button> : null}
    {assisted && <p>填寫機台的正數，紀錄將顯示為減重。例如 30 代表輔助 −30 kg，數字越大越省力。</p>}
    <div className="set-editor__heading"><span>組別</span>{weightVisible ? <span>{assisted ? "輔助" : "重量"} kg</span> : null}<span>{item.tracking === "time" ? "時間 秒" : "次數"}</span><span>完成</span></div>
    {item.entries.map((entry, index) => {
      const value = item.tracking === "time" ? entry.durationSeconds : entry.reps;
      const valid = canCompleteSet(item.tracking, entry);
      return <div className={`set-editor__row${entry.completed ? " is-complete" : ""}`} key={entry.id}>
        <strong>{index + 1}</strong>
        {weightVisible ? <input aria-label={`第 ${index + 1} 組重量`} type="number" min="0" max="1000" step="0.5" inputMode="decimal" placeholder={weightPlaceholder} disabled={disabled} value={entry.weight ?? ""} onChange={event => onChange(entry.id, { weight: number(event.target.value) })} /> : null}
        <input aria-label={`第 ${index + 1} 組${item.tracking === "time" ? "秒數" : "次數"}`} type="number" min="1" step="1" inputMode="numeric" disabled={disabled} value={value ?? ""} onChange={event => onChange(entry.id, item.tracking === "time" ? { durationSeconds: number(event.target.value) } : { reps: number(event.target.value) })} />
        <button className="set-editor__complete" aria-label={`${entry.completed ? "取消完成" : "完成"}第 ${index + 1} 組`} aria-pressed={entry.completed} disabled={disabled || !entry.completed && !valid} onClick={() => onComplete(entry)}>{entry.completed ? <><Check size={17} />完成</> : "完成"}</button>
        {!valid ? <small role="status">{item.tracking === "time" ? "請填 1～86400 整秒" : "請填 1～1000 整數次"}，重量可留白或填 0～1000 kg。</small> : null}
        <div className="set-editor__tools">{item.tracking === "time" && !entry.completed ? <button className="set-editor__timer" disabled={disabled || !valid} onClick={() => onTimer(entry)}>開始第 {index + 1} 組倒數</button> : null}<button className="set-editor__delete" disabled={disabled} title="刪除此組" aria-label={`刪除第 ${index + 1} 組`} onClick={() => onRemove(entry.id)}><Trash2 size={17} /></button></div>
      </div>;
    })}
    <p>打卡前可修正每組，點 ✓ 可取消完成。</p>
  </section>;
}
