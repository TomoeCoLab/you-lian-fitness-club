import { useState } from "react";
import { Check, ChevronRight, Pause, PencilLine, Play, RotateCcw, Settings2 } from "lucide-react";
import { clockLabel, durationLabel, displayMetrics, hasMetrics, metricsFromNote, metricsLabel, speedLabel } from "../lib/cardio";
import { itemKey, phaseLabels } from "../lib/workoutPlan";
import { adjustTimer, startTimer, type Countdown } from "../lib/timer";
import type { ExerciseSetEntry, WorkoutItem } from "../types";
import { RestTimer, useSeconds } from "./RestTimer";

type Props = {
  items: WorkoutItem[]; index: number; timer: Countdown | null;
  onTimer: (timer: Countdown | null) => void;
  onCommit: (items: WorkoutItem[], focusKey?: string) => boolean;
  onCheckout: () => void; onReplace: () => void;
};

export function CardioTraining({ items, index, timer, onTimer, onCommit, onCheckout, onReplace }: Props) {
  const item = items[index];
  const entry = item.entries.find(e => e.id === timer?.entryId) ?? item.entries.find(e => !e.completed) ?? item.entries.at(-1)!;
  const [editing, setEditing] = useState(false);
  const [notesOpen, setNotesOpen] = useState(!!item.sessionNote);
  const work = timer?.kind === "work" ? timer : null;
  const seconds = useSeconds(work);
  const running = !!work && seconds > 0 && work.pausedRemaining == null;
  const fromNote = metricsFromNote(item.note);
  const inferred = !hasMetrics(entry) && hasMetrics(fromNote);
  const metrics = inferred ? fromNote : entry;
  const adjusted = !inferred && hasMetrics(fromNote) && metricsLabel(entry) !== metricsLabel(fromNote);
  const inBlock = (other?: WorkoutItem) => other?.exerciseId === item.exerciseId && other.tracking === "time";
  let first = index, end = index + 1;
  while (first > 0 && inBlock(items[first - 1])) first--;
  while (inBlock(items[end])) end++;
  const segments = items.slice(first, end).flatMap(movement => movement.entries.map(set => ({
    movement, set, values: displayMetrics(set, movement.note), seconds: set.durationSeconds ?? 0,
  })));
  const position = segments.findIndex(s => s.set === entry);
  const next = segments.slice(position + 1).find(segment => !segment.set.completed);
  const nextMovement = next?.movement ?? items.slice(end).find(movement => movement.entries.some(set => !set.completed));
  const sum = (group: typeof segments) => group.reduce((n, s) => n + s.seconds, 0);
  const before = sum(segments.slice(0, position));
  const total = sum(segments);
  const done = sum(segments.filter(s => s.set.completed));
  const planned = entry.durationSeconds ?? 0;
  const hasSlope = segments.some(s => s.values.inclinePercent != null);
  const max = Math.max(1, ...segments.map(s => hasSlope ? Math.abs(s.values.inclinePercent ?? 0) : s.seconds));
  const unfinished = items.find(m => m.entries.some(e => !e.completed && e !== entry));
  const fields = (patch: Partial<ExerciseSetEntry>) => items.map(m => m === item
    ? { ...m, entries: item.entries.map(e => e === entry ? { ...e, ...patch } : e) } : m);
  const jump = (movement: WorkoutItem) => {
    if (onCommit(items, itemKey(movement))) onTimer(null);
  };
  const finish = () => {
    const rest = nextMovement || unfinished ? startTimer(entry, "rest", item.restSeconds) : null;
    const target = rest ? item : nextMovement ?? unfinished ?? item;
    if (onCommit(fields({ completed: true }), itemKey(target))) onTimer(rest);
  };
  const ready = planned > 0 && planned <= 86400 && Number.isInteger(planned);
  const afterRest = () => {
    const target = nextMovement ?? unfinished;
    if (target) jump(target);
    else onTimer(null);
  };
  const adopt = () => {
    onCommit(items.map((m, i) => {
      if (i < first || i >= end) return m;
      const hints = metricsFromNote(m.note);
      return { ...m, entries: m.entries.map(set => !set.completed && !hasMetrics(set) ? { ...set, ...hints } : set) };
    }));
  };
  return <section className="interval-session">
    <div className="interval-plan-name">{item.templateName ?? phaseLabels[item.phase ?? "main"]}</div>
    <div className="interval-title"><h1>{item.exerciseName}</h1><strong>第 {position + 1} / {segments.length} 段</strong></div>
    <div className="interval-display">
      <div><span role="status">{entry.completed ? "已完成" : work ? !seconds ? "本段時間到" : running ? "本段剩餘" : "已暫停" : "本段時間"}</span>
        <span>{clockLabel(before)} – {clockLabel(before + planned)}</span></div>
      <strong role="timer">{clockLabel(work ? seconds : planned)}</strong>
      <div className="interval-numbers">
        <span>坡度<b>{metrics.inclinePercent ?? "—"} <small>%</small></b></span>
        <span>速度<b>{metrics.speedKmh == null ? "—" : speedLabel(metrics.speedKmh)} <small>km/h</small></b></span>
      </div>
    </div>
    <div className="interval-chart" role="img" aria-label={segments.map((s, i) => `第 ${i + 1} 段 ${durationLabel(s.seconds)} ${metricsLabel(s.values)}`).join("，")}>
      {segments.map(({ set, values, seconds: duration }) => {
        const height = hasSlope ? Math.abs(values.inclinePercent ?? 0) : duration;
        return <span key={set.id} data-current={set === entry} style={{ flexGrow: Math.max(.5, duration * segments.length / Math.max(total, 1)) }}>
          {(segments.length <= 9 || set === entry) && (hasSlope ? values.inclinePercent != null ? values.inclinePercent + "%" : "—" : clockLabel(duration))}
          <i style={{ height: 6 + 40 * height / max }} />
        </span>;
      })}
    </div>
    <div className="interval-progress"><span>已完成 {durationLabel(done)}</span><span>共 {durationLabel(total)}</span></div>
    {item.note && <p className="interval-note">{adjusted && <strong>原課表備註（本段數值已調整）<br /></strong>}{item.note}</p>}
    {inferred && !entry.completed && <div className="interval-hint">
      <span>數值來自備註，請核對。</span><button onClick={adopt}>採用各段備註設定</button>
    </div>}
    {next ? <div className="interval-next">
      <span>下一段 · 第 {segments.indexOf(next) + 1} 段<strong>{metricsLabel(next.values) || next.movement.note || next.movement.exerciseName}</strong></span>
      <b>{clockLabel(next.seconds)}</b>
    </div> : nextMovement ? <div className="interval-next"><span>下一個動作<strong>{nextMovement.exerciseName}</strong></span></div>
      : <div className="interval-next"><span>{unfinished ? "仍有未完成的動作" : "最後一段"}</span></div>}
    <div className="interval-tools">
      <button onClick={() => setNotesOpen(v => !v)} aria-expanded={notesOpen}><PencilLine size={17} />{notesOpen ? "收起備註" : "寫下本段備註"}</button>
      <button disabled={!!timer} onClick={() => setEditing(v => !v)} aria-expanded={editing}><Settings2 size={17} />本段設定</button>
    </div>
    {notesOpen && <textarea aria-label="本次動作備註" maxLength={200} rows={2} placeholder="記錄本段的感受或調整" value={item.sessionNote ?? ""}
      onChange={e => onCommit(items.map(m => m === item ? { ...m, sessionNote: e.target.value } : m))} />}
    {editing && !timer && <form className="interval-edit" key={entry.id} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const read = (key: string) => data.get(key) === "" ? undefined : Number(data.get(key));
      const restSeconds = Number(data.get("rest"));
      if (onCommit(fields({ durationSeconds: Number(data.get("duration")), inclinePercent: read("incline"), speedKmh: read("speed"),
        weight: read("weight") ?? null }).map((m, i) => i === index ? { ...m, restSeconds } : m))) setEditing(false);
    }}>
      <div className="editor-pair">
        <label>時間（秒）<input name="duration" required type="number" min="1" max="86400" defaultValue={planned} inputMode="numeric" /></label>
        <label>段後休息（秒）<input name="rest" required type="number" min="0" max="3600" defaultValue={item.restSeconds} inputMode="numeric" /></label>
        <label>坡度（%）<input name="incline" type="number" min="-100" max="100" step="any" defaultValue={metrics.inclinePercent} inputMode="decimal" /></label>
        <label>速度（km/h）<input name="speed" type="number" min="0" max="200" step="any" defaultValue={metrics.speedKmh} inputMode="decimal" /></label>
        <label>負重（kg）<input name="weight" type="number" min="0" max="1000" step="any" defaultValue={entry.weight ?? ""} inputMode="decimal" /></label>
      </div>
      <button className="primary-button" type="submit">套用本段設定</button>
      {!entry.completed && <button type="button" onClick={onReplace}>替換動作</button>}
    </form>}
    {entry.completed && <button className="text-action" onClick={() => { onCommit(fields({ completed: false })); onTimer(null); }}>取消完成本段</button>}
    <footer className="interval-actions">
      {timer?.kind === "rest" && <RestTimer timer={timer} label={`${item.exerciseName} · 第 ${position + 1} 段`} onChange={onTimer} />}
      {entry.completed ? (nextMovement || unfinished ?
        <button className="interval-primary" onClick={afterRest}>{timer ? "結束休息，" : ""}{next ? "前往下一段" : "下一個動作"}<ChevronRight size={19} /></button>
        : <button className="interval-primary" onClick={onCheckout}>儲存並打卡</button>)
      : work ? <>
        {seconds > 0 && <button onClick={() => onTimer(adjustTimer(work, "toggle"))}>{running ? <Pause /> : <Play />}{running ? "暫停" : "繼續"}</button>}
        <button onClick={() => onTimer(null)} aria-label="重設本段計時"><RotateCcw /></button>
        <button className="interval-primary" onClick={finish}><Check size={19} />{!item.restSeconds && next ? "完成並換段" : "完成此段"}</button>
      </> : <button className="interval-primary" disabled={!ready || editing} onClick={() => onTimer(startTimer(entry, "work", planned))}><Play size={21} />開始第 {position + 1} 段</button>}
    </footer>
  </section>;
}
