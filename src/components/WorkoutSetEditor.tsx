import { useState } from "react";
import { Check, ChevronDown, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { canCompleteSet } from "../lib/workoutPlan";
import type { ExerciseSetEntry, WorkoutItem } from "../types";
import { isAssisted, isLevel, loadLabel, maxLoad, recordingFor } from "../lib/equipment";
import { volumeSummary } from "../lib/trainingStats";
import { completedExercises, describeSet } from "../lib/recordDisplay";
import { BodyMassPanel } from "./BodyMassPanel";
import { GearControl } from "./EquipmentFields";

function RestIntervalControl({ item, recommendedSeconds, disabled, onChange }: {
  item: WorkoutItem;
  recommendedSeconds: number;
  disabled: boolean;
  onChange: (seconds: number) => void;
}) {
  return <section className="rest-interval-control" aria-label="組間休息設定">
    <div><strong>預設組間休息</strong><small>動作建議 {recommendedSeconds} 秒</small></div>
    <div className="rest-interval-control__input">
      <button type="button" aria-label="縮短預設休息 15 秒" disabled={disabled || item.restSeconds <= 0} onClick={() => onChange(Math.max(0, item.restSeconds - 15))}>−15</button>
      <input aria-label="組間休息秒數" type="number" min="0" max="3600" step="1" inputMode="numeric" disabled={disabled} value={item.restSeconds} onChange={(event) => {
        const next = event.currentTarget.valueAsNumber;
        if (Number.isInteger(next) && next >= 0 && next <= 3600) onChange(next);
      }} />
      <span>秒</span>
      <button type="button" aria-label="延長預設休息 15 秒" disabled={disabled || item.restSeconds >= 3600} onClick={() => onChange(Math.min(3600, item.restSeconds + 15))}>+15</button>
    </div>
  </section>;
}

function SessionNoteField({ item, disabled, onChange }: { item: WorkoutItem; disabled: boolean; onChange: (value: string) => void }) {
  const value = item.sessionNote ?? "";
  return <label className="session-note-field">
    <span><strong>本次備註</strong><small>選填，打卡後可見</small></span>
    <textarea aria-label="本次動作備註" maxLength={200} rows={1} disabled={disabled} value={value} onChange={(event) => onChange(event.currentTarget.value)} placeholder="記下這次的狀態或調整…" />
    <small className="session-note-field__count">{value.length} / 200</small>
  </label>;
}

export function WorkoutSetEditor({ item, scope, disabled, onApply, onChange, onComplete, onRemove, onTimer,
  onAdd, onRestChange, onNoteChange, recommendedSeconds }: {
  onAdd: () => void;
  onRestChange: (rest: number) => void;
  onNoteChange: (text: string) => void;
  recommendedSeconds: number;
  onRemove: (id: string) => void;
  onTimer: (entry: ExerciseSetEntry) => void;
  item: WorkoutItem; scope: string; disabled: boolean;
  onApply: (entries: ExerciseSetEntry[]) => boolean;
  onChange: (id: string, patch: Partial<ExerciseSetEntry>) => void;
  onComplete: (entry: ExerciseSetEntry) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [showWeight, setShowWeight] = useState(() => item.entries.some(entry => entry.weight != null));
  const current = item.entries.find(e => !e.completed) ?? item.entries.at(-1)!;
  const mode = recordingFor(current, item.exerciseId, item.exerciseName);
  const volume = volumeSummary(completedExercises([item]));
  const mixed = item.entries.some(e => (e.unit ?? "kg") !== (current.unit ?? "kg") || e.basis !== current.basis ||
    recordingFor(e, item.exerciseId, item.exerciseName) !== mode);
  const timed = item.tracking === "time";
  const weightVisible = !timed || showWeight || mode === "loadedTime";
  const number = (text: string) => text.trim() === "" ? null : Number(text);
  const heading = isAssisted(mode) ? "輔助" : mode === "added" || mode === "bodyweight" ? "加重" : mode === "level" ? "阻力" :
    current.basis === "perHand" ? "每手" : current.basis === "eachSide" ? "每側" : current.basis === "split" ? "左側" : "重量";
  return <section className={weightVisible ? "set-editor" : "set-editor set-editor--timed"} data-editing={editing} aria-label="全部組數紀錄">
    {isAssisted(mode) && <p>{isLevel(mode) ? "依機台標示填輔助等級。" : "填正數，紀錄會顯示為輔助減重。"}同一機台的輔助越大，通常越省力。</p>}
    {mode === "bodyweight" && <p>留空代表自重。填入額外負重就會記為加重。</p>}
    {current.basis === "eachSide" && <p>左右各做相同次數，填單側的重量和次數。</p>}
    <div className="set-editor__heading"><span>組</span>{weightVisible && <span>{mixed ? "數值" : heading + " " + (isLevel(mode) ? "級" : current.unit ?? "kg")}</span>}
      <span>{timed ? "時間 秒" : !mixed && current.basis === "split" ? "左側次數" : "次數"}</span><span className="sr-only">完成</span></div>
    {item.entries.map((entry, index) => {
      const label = "第 " + (index + 1) + " 組";
      const value = timed ? entry.durationSeconds : entry.reps;
      const valid = canCompleteSet(item.tracking, entry);
      const type = recordingFor(entry, item.exerciseId, item.exerciseName);
      const level = isLevel(type);
      const split = entry.basis === "split";
      const change = (patch: Partial<ExerciseSetEntry>) => onChange(entry.id, patch);
      const placeholder = loadLabel({ weight: null, recording: entry.recording }, item.exerciseId, item.exerciseName);
      const changeLoad = (raw: string) => {
        const n = number(raw);
        if (level) change({ level: n ?? undefined });
        else if (type === "bodyweight" && n != null && n > 0) change({ weight: n, recording: "added" });
        else change({ weight: n });
      };
      return <div className={"set-editor__row" + (entry.completed ? " is-complete" : "")} key={entry.id} data-current={entry === current && !entry.completed}>
        <strong>{index + 1}{mixed && <span className="row-unit">{level ? "級" : type === "bodyweight" ? "自重" : entry.unit ?? "kg"}</span>}</strong>
        {weightVisible && <input aria-label={label + (level ? "等級" : split ? "左側重量" : "重量")} type="number" min="0"
          max={level ? 1000 : maxLoad(entry.unit)} step="any" inputMode="decimal" placeholder={level ? "選填" : placeholder}
          disabled={disabled} value={(level ? entry.level : entry.weight) ?? ""} onChange={event => changeLoad(event.target.value)} />}
        <input aria-label={label + (timed ? "秒數" : split ? "左側次數" : "次數")} type="number" min="1" max={timed ? 86400 : 1000} step="1"
          inputMode="numeric" disabled={disabled} value={value ?? ""} onChange={event => change(timed ? { durationSeconds: number(event.target.value) } : { reps: number(event.target.value) })} />
        <button className="set-editor__complete" aria-label={(entry.completed ? "取消完成" : "完成") + label} aria-pressed={entry.completed}
          disabled={disabled || !entry.completed && !valid} onClick={() => onComplete(entry)}>{entry.completed ? <><Check size={17} />完成</> : "完成"}</button>
        {split && <>
          <span className="right-side">右</span>
          <input aria-label={label + "右側重量"} type="number" min="0" step="any" max={maxLoad(entry.unit)} inputMode="decimal" placeholder="右側重量"
            disabled={disabled} value={entry.rightWeight ?? ""} onChange={e => change({ rightWeight: number(e.target.value) })} />
          <input aria-label={label + "右側次數"} type="number" min="1" max="1000" inputMode="numeric"
            disabled={disabled} value={entry.rightReps ?? ""} onChange={e => change({ rightReps: number(e.target.value) })} />
        </>}
        {!valid ? <small role="status">{timed ? "請填 1～86400 整秒" : "次數請填 1～1000 的整數"}，請核對數值與單位。</small> :
          (isAssisted(type) || split || mixed) &&
            <small className="set-description">{describeSet(entry, item.exerciseId, item.note, item.exerciseName)}</small>}
        <div className="set-editor__tools">{timed && !entry.completed && <button className="set-editor__timer" disabled={disabled || !valid} onClick={() => onTimer(entry)}>開始第 {index + 1} 組倒數</button>}
          {editing && <button className="set-editor__delete" disabled={disabled} title="刪除此組" aria-label={"刪除" + label} onClick={() => onRemove(entry.id)}><Trash2 size={18} /></button>}
        </div>
      </div>;
    })}
    <div className="set-editor__actions">
      <button className="add-set-button" disabled={disabled || item.entries.length >= 20} onClick={onAdd}><Plus size={17} />新增一組</button>
      <button disabled={disabled} aria-pressed={editing} onClick={() => setEditing(value => !value)}>{editing ? "結束編輯" : "編輯組數"}</button>
    </div>
    {volume && <div className="volume-strip">{volume}</div>}
    <details className="workout-settings">
      <summary>
        <SlidersHorizontal size={17} />
        <span>訓練設定</span>
        <small>{item.restSeconds ? "休息 " + item.restSeconds + " 秒" : "不休息"} · {item.sessionNote?.trim() ? "已寫備註" : "器材與備註"}</small>
        <ChevronDown size={17} />
      </summary>
      <RestIntervalControl item={item} recommendedSeconds={recommendedSeconds} disabled={disabled} onChange={onRestChange} />
      {timed && mode !== "loadedTime" && <button className="text-action" onClick={() => setShowWeight(v => !v)}>{showWeight ? "收起負重欄" : "需要記錄負重？"}</button>}
      <GearControl item={item} scope={scope} disabled={disabled} onApply={onApply} />
      {item.entries.some(entry => ["assisted", "added", "bodyweight"].includes(recordingFor(entry, item.exerciseId, item.exerciseName))) &&
        <BodyMassPanel scope={scope} item={item} />}
      <SessionNoteField item={item} disabled={disabled} onChange={onNoteChange} />
      <p>打卡前都能修改，點已完成的組別可取消完成。</p>
    </details>
  </section>;
}
