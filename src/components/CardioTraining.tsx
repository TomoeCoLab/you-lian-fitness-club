import { TimeTrack } from "./TimeTrack";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Pause, PencilLine, Play, RotateCcw, Settings2, SkipBack, SkipForward } from "lucide-react";
import { clockLabel, durationLabel, displayMetrics, hasMetrics, metricsFromNote, metricsLabel, metricParts, timedRecording, treadmillSummary } from "../lib/cardio";
import { itemKey, phaseLabels, canCompleteSet } from "../lib/workoutPlan";
import { todayKey } from "../lib/date";
import { advanceIntervals, intervalBlock, returnToInterval, type IntervalChange } from "../lib/intervals";
import { adjustTimer, startTimer, type Countdown } from "../lib/timer";
import { CardioFields, GearControl, LoadFields } from "./EquipmentFields";
import { gearBook, profileFor, rememberGear } from "../lib/gearPreferences";
import type { ExerciseSetEntry, WorkoutItem, SetDose } from "../types";
import { useSeconds } from "./RestTimer";
import { useTrainingOption, useWorkoutWakeLock } from "./useWorkoutWakeLock";

type Props = {
  scope: string; date: string;
  items: WorkoutItem[]; index: number; timer: Countdown | null;
  onTimer: (timer: Countdown | null) => void;
  onCommit: (items: WorkoutItem[], focusKey?: string) => boolean;
  onCheckout: () => void; onReplace: () => void;
};

export function CardioTraining({ scope, date, items, index, timer, onTimer, onCommit, onCheckout, onReplace }: Props) {
  const item = items[index];
  const entry = item.entries.find(e => e.id === timer?.entryId) ?? item.entries.find(e => !e.completed) ?? item.entries.at(-1)!;
  const [editingId, setEditing] = useState("");
  const [notesId, setNotes] = useState(item.sessionNote ? entry.id : "");
  const [confirmId, setConfirm] = useState("");
  const [auto, setAuto] = useTrainingOption(scope, "auto", true);
  const [keepAwake, setKeepAwake] = useTrainingOption(scope, "screen", false);
  const editing = editingId === entry.id;
  const notesOpen = notesId === entry.id;
  const seconds = useSeconds(timer);
  const resting = timer?.kind === "rest";
  const running = !!timer && seconds > 0 && timer.pausedRemaining == null;
  const wake = useWorkoutWakeLock(keepAwake && running);
  const confirm = !!timer && !resting && seconds > 0 && confirmId === entry.id;
  const fromNote = metricsFromNote(item.note);
  const inferred = !hasMetrics(entry) && entry.metricsSource !== "manual" && hasMetrics(fromNote) && timedRecording(item.exerciseName, entry) === "treadmill";
  const mode = timedRecording(item.exerciseName, entry);
  const metrics = { ...displayMetrics(entry, item.note), recording: mode };
  const readings = metricParts(metrics, entry.actualSeconds ?? entry.durationSeconds);
  if (mode === "treadmill") {
    if (!readings.some(m => m.label === "坡度")) readings.unshift({ label: "坡度", value: "—", unit: "%" });
    if (!readings.some(m => m.label === "速度")) readings.push({ label: "速度", value: "—", unit: "km/h" });
  }
  const adjusted = !inferred && hasMetrics(fromNote) && metricsLabel(metrics) !== metricsLabel(fromNote);
  const { first, end, segments: block } = intervalBlock(items, index);
  const segments = block.map(({ movement, set }) => ({
    movement, set, values: displayMetrics(set, movement.note), seconds: set.durationSeconds ?? 0,
  }));
  const position = segments.findIndex(s => s.set === entry);
  const next = segments.slice(position + 1).find(segment => !segment.set.completed);
  const nextMovement = next?.movement ?? items.slice(end).find(movement => movement.entries.some(set => !set.completed));
  const previous = segments[resting ? position : position - 1];
  const recent = entry.completed && entry.actualSeconds ? segments[position] : previous;
  const recoverable = recent?.set.completed && recent.set.actualSeconds && !editing ? recent : null;
  const sum = (group: typeof segments) => group.reduce((n, s) => n + s.seconds, 0);
  const before = sum(segments.slice(0, position));
  const total = sum(segments);
  const done = segments.reduce((n, s) => n + (s.set.completed ? s.set.actualSeconds ?? s.seconds : 0), 0);
  const estimate = treadmillSummary(items.slice(first, end).map(m => ({ name: m.exerciseName, note: m.note, entries: m.entries })));
  const planned = entry.durationSeconds ?? 0;
  const hasSlope = segments.some(s => s.values.inclinePercent != null);
  const max = Math.max(1, ...segments.map(s => hasSlope ? Math.abs(s.values.inclinePercent ?? 0) : s.seconds));
  const unfinished = items.find(m => m.entries.some(e => !e.completed && e !== entry));
  const fields = (patch: Partial<ExerciseSetEntry>) => items.map(m => m === item
    ? { ...m, entries: item.entries.map(e => e === entry ? { ...e, ...patch } : e) } : m);
  const lockedUntil = useRef(0);
  const apply = (change: IntervalChange | null) => {
    if (!change || date !== todayKey()) return;
    if (onCommit(change.items, change.focus)) {
      lockedUntil.current = Date.now() + 500;
      setConfirm("");
      setEditing("");
      onTimer(change.timer);
    }
  };
  const goBack = (segment: typeof previous) => {
    if (Date.now() < lockedUntil.current || !segment) return;
    apply(returnToInterval(items, segment.movement, segment.set, Date.now(), timer?.pausedRemaining != null));
  };
  const finish = (manual: boolean) => {
    if (timer) apply(advanceIntervals(items, timer, auto, Date.now(), manual));
  };
  const elapsed = useEffectEvent(() => finish(false));
  useEffect(() => {
    if (auto && timer && !seconds && timer.pausedRemaining == null) elapsed();
  }, [auto, timer, seconds]);
  const toggle = () => {
    if (Date.now() < lockedUntil.current) return;
    lockedUntil.current = Date.now() + 450;
    onTimer(timer ? adjustTimer(timer, "toggle") : startTimer(entry, "work", planned));
  };
  const ready = canCompleteSet("time", entry);
  const afterRest = () => {
    const target = nextMovement ?? unfinished;
    if (target && onCommit(items, itemKey(target))) onTimer(null);
  };
  const adopt = () => {
    onCommit(items.map((m, i) => {
      if (i < first || i >= end) return m;
      const hints = metricsFromNote(m.note);
      return { ...m, entries: m.entries.map(set => !set.completed && !hasMetrics(set) && set.metricsSource !== "manual" && timedRecording(m.exerciseName, set) === "treadmill" ? { ...set, ...hints } : set) };
    }));
  };
  return <section className="interval-session">
    <div className="interval-plan-name">{item.templateName ?? phaseLabels[item.phase ?? "main"]}</div>
    <div className="interval-title"><h1>{item.exerciseName}</h1><strong>第 {position + 1} / {segments.length} 段</strong></div>
    {recoverable && <div className="interval-hint interval-undo">
      <span>第 {segments.indexOf(recoverable) + 1} 段提早結束</span>
      <button onClick={() => goBack(recoverable)}>補回剩餘 {clockLabel(recoverable.seconds - recoverable.set.actualSeconds!)}</button>
    </div>}
    <div className="interval-display" data-running={running} data-resting={resting}>
      <div><span role="status">{timer ? !seconds ? resting ? "休息完成" : "本段時間到" : running ? resting ? "休息中" : "本段剩餘" : "已暫停" : entry.completed ? unfinished ? "本段已完成" : "全部完成 · 實做時間" : "本段時間"}</span>
        <span>{clockLabel(before)} – {clockLabel(before + planned)}</span></div>
      <strong role="timer" data-long={(timer ? seconds : entry.completed && !unfinished ? done : planned) >= 3600}>{clockLabel(timer ? seconds : entry.completed ? !unfinished ? done : entry.actualSeconds ?? planned : planned)}</strong>
      <TimeTrack key={"track-" + entry.id + (timer?.kind ?? "")} seconds={timer ? seconds : entry.completed ? 0 : planned} duration={timer?.seconds ?? planned} />
      {readings.length > 0 ? <div className="interval-numbers" key={entry.id}>
        {readings.map(part => <span key={part.label}>{part.label}<b>{part.value} <small>{part.unit}</small></b></span>)}
      </div> : <span>{entry.completed ? "本段僅記錄時間" : "可在本段設定填寫器材數值"}</span>}
    </div>
    {segments.length > 1 && <div className="interval-chart" role="img" aria-label={segments.map((s, i) => `第 ${i + 1} 段 ${durationLabel(s.seconds)} ${metricsLabel(s.values)}`).join("，")}>
      {segments.map(({ set, values, seconds: duration }) => {
        const height = hasSlope ? Math.abs(values.inclinePercent ?? 0) : duration;
        return <span key={set.id} data-done={set.completed} data-current={set === entry} style={{ flexGrow: Math.max(.5, duration * segments.length / Math.max(total, 1)) }}>
          {(segments.length <= 9 || set === entry) && (hasSlope ? values.inclinePercent != null ? values.inclinePercent + "%" : "—" : clockLabel(duration))}
          <i style={{ height: 6 + 40 * height / max }} />
        </span>;
      })}
    </div>}
    <div className="interval-progress"><span>已完成 {durationLabel(done)}</span><span>共 {durationLabel(total)}</span></div>
    {estimate && <p className="interval-estimate">{estimate}</p>}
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
      <button onClick={() => setNotes(notesOpen ? "" : entry.id)} aria-expanded={notesOpen}><PencilLine size={17} />{notesOpen ? "收起備註" : "寫下本段備註"}</button>
      {!timer && !entry.completed && <button onClick={() => setEditing(editing ? "" : entry.id)} aria-expanded={editing}><Settings2 size={17} />本段設定</button>}
      {timer && resting && <button onClick={() => onTimer(adjustTimer(timer, "extend"))}>再休 15 秒</button>}
    </div>
    {notesOpen && <textarea aria-label="本次動作備註" maxLength={200} rows={2} placeholder="記錄本段的感受或調整" value={item.sessionNote ?? ""}
      onChange={e => onCommit(items.map(m => m === item ? { ...m, sessionNote: e.target.value } : m))} />}
    {editing && !timer && <div>
      <GearControl item={item} scope={scope} disabled={false}
        onApply={entries => onCommit(items.map(m => m === item ? { ...m, entries } : m))} />
      <IntervalEditor scope={scope} key={[entry.id, entry.unit, entry.recording, entry.machineId].join(":")} item={item} entry={entry}
        onReplace={onReplace} onSave={(values, restSeconds) => {
          if (!onCommit(fields(values).map((m, i) => i === index ? { ...m, restSeconds } : m))) return false;
          setEditing("");
          return true;
        }} />
    </div>}
    <details className="workout-settings interval-settings">
      <summary>
        <Settings2 size={17} /><span>計時選項</span>
        <small>{auto ? "自動換段" : "手動換段"}{wake === "active" ? " · 亮屏中" : ""}</small>
        <ChevronDown size={17} />
      </summary>
      <div className="timer-options">
        <label><input type="checkbox" checked={auto} onChange={e => {
          if (e.target.checked && timer && seconds === 0) onTimer({ ...timer, deadline: Date.now() });
          setAuto(e.target.checked);
        }} />自動換段</label>
        <label><input type="checkbox" disabled={wake === "unsupported"} checked={keepAwake && wake !== "unsupported"}
          onChange={e => setKeepAwake(e.target.checked)} />保持螢幕亮起</label>
      </div>
      {wake === "unsupported" && <p className="timer-message">此瀏覽器不支援保持亮屏。</p>}
      {timer && <button type="button" className="reset-timer" onClick={() => { setConfirm(""); onTimer(null); }}>
        <RotateCcw size={17} />{resting ? "停止休息倒數" : "重設本段計時"}
      </button>}
    </details>
    {wake === "blocked" && <p className="timer-message" role="status">系統已停止保持亮屏，倒數仍會繼續。</p>}
    {entry.completed && !resting && <button className="text-action" onClick={() => {
      if (onCommit(fields({ completed: false, actualSeconds: undefined }))) onTimer(null);
    }}>取消完成本段</button>}
    <footer className="interval-actions">
      {confirm && <div className="interval-confirm" role="group" aria-label="提早結束本段">
        <span>只記錄已做的 {clockLabel(Math.max(0, planned - seconds))}{entry.distanceMeters != null && "，不計原訂距離"}</span>
        <button onClick={() => setConfirm("")}>取消</button>
        <button disabled={seconds >= planned} onClick={() => finish(true)}>確認提早結束</button>
      </div>}
      <button aria-label="上一段" className="interval-step" title="上一段" disabled={editing || !previous}
        onClick={() => goBack(previous)}><SkipBack /><span>上一段</span></button>
      {timer && !seconds ? <button className="interval-primary" onClick={() => finish(true)}>
        <Check size={20} />{resting ? "結束休息" : next && !item.restSeconds ? "完成並換段" : "完成此段"}</button>
      : entry.completed && !timer ? nextMovement || unfinished ?
        <button className="interval-primary" onClick={afterRest}>{next ? "前往下一段" : "下一個動作"}<ChevronRight size={19} /></button>
        : <button className="interval-primary" onClick={onCheckout}>儲存並打卡</button>
      : <button className="interval-primary" disabled={!ready || editing} onClick={toggle}>
        {running ? <Pause /> : <Play />}{timer ? running ? "暫停" : "繼續" : "開始第 " + (position + 1) + " 段"}</button>}
      <button className="interval-step" disabled={!timer || !seconds || confirm || (!resting && seconds >= planned)}
        aria-label={resting ? "略過休息" : next ? "下一段" : "提早結束"} onClick={() => {
          if (Date.now() < lockedUntil.current) return;
          if (resting) finish(true);
          else setConfirm(entry.id);
        }}><SkipForward /><span>{resting ? "略過休息" : next ? "下一段" : "提早結束"}</span></button>
    </footer>
  </section>;
}

function IntervalEditor({ scope, item, entry, onSave, onReplace }: {
  scope: string; item: WorkoutItem; entry: ExerciseSetEntry;
  onSave: (values: SetDose, rest: number) => boolean; onReplace: () => void;
}) {
  const mode = timedRecording(item.exerciseName, entry);
  const [values, setValues] = useState<SetDose>(() => ({ ...entry, ...displayMetrics(entry, item.note), recording: mode }));
  const [profile] = useState(() => profileFor(gearBook(scope, item.exerciseId), entry.machineId));
  const update = (patch: Partial<SetDose>) => setValues(v => ({ ...v, ...patch }));
  return <form className="interval-edit" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!canCompleteSet("time", values) || !onSave(values, Number(data.get("rest")))) return;
    try {
      rememberGear(scope, item.exerciseId, { ...profile, recording: mode, unit: values.unit,
        speedUnit: values.speedMph != null ? "speedMph" : values.level != null ? "level" : "speedKmh",
        slopeUnit: values.inclineLevel != null ? "inclineLevel" : "inclinePercent" });
    } catch { /* The updated set was persisted independently of display preferences. */ }
  }}>
    <div className="editor-pair">
      <label>時間（秒）<input name="duration" required type="number" min="1" max="86400" inputMode="numeric"
        value={values.durationSeconds ?? ""} onChange={e => update({ durationSeconds: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
      <label>段後休息（秒）<input name="rest" required type="number" min="0" max="3600" defaultValue={item.restSeconds} inputMode="numeric" /></label>
      <CardioFields mode={mode} values={values} initial={profile} onChange={update} />
      <LoadFields set={values} mode={mode} onChange={update} />
    </div>
    <button className="primary-button" type="submit">套用本段設定</button>
    <button type="button" onClick={onReplace}>替換動作</button>
  </form>;
}
