import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import type { CustomExercise, SaveTemplate, SetDose, WorkoutTemplate, WorkoutTemplateItem } from "../types";
import { exercises } from "../data/exercises";
import { exerciseAliases } from "../lib/exerciseGuidance";
import { hasMetrics, metricsFromNote, templateDoses } from "../lib/cardio";
import { phaseLabels } from "../lib/workoutPlan";
import { TrainingSheet } from "./TrainingSheet";

type Row = WorkoutTemplateItem & { key: string; entries: SetDose[] };
const makeRow = (item: WorkoutTemplateItem): Row => ({ ...item, key: crypto.randomUUID(), entries: templateDoses(item) });
const toItem = ({ key: _key, ...row }: Row): WorkoutTemplateItem => ({
  ...row, sets: row.entries.length, weight: row.entries[0].weight, reps: row.entries[0].reps, durationSeconds: row.entries[0].durationSeconds,
});

export function TemplateEditor({ original, copy, customs, onSave, onSaved, onClose }: {
  original: WorkoutTemplate; copy: boolean; customs: CustomExercise[]; onSave: SaveTemplate;
  onSaved: (template: WorkoutTemplate) => void; onClose: () => void;
}) {
  const [rows, setRows] = useState(() => original.items.map(item => makeRow({ ...item, phase: item.phase ?? original.kind ?? "main" })));
  const [name, setName] = useState(copy ? original.name.slice(0, 35) + " 副本" : original.name);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const input = useRef<HTMLSelectElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const close = () => {
    if (busy) return;
    if (dirty) setConfirmExit(true);
    else onClose();
  };
  const change = (next: Row[]) => { setDirty(true); setError(""); setRows(next); };
  const update = (row: Row, patch: Partial<Row>) => change(rows.map(item => item === row ? { ...row, ...patch } : item));
  const dose = (row: Row, i: number, patch: Partial<SetDose>) => update(row, {
    entries: row.entries.map((entry, index) => index === i ? { ...entry, ...patch } : entry),
  });
  const move = (i: number, to: number) => {
    const next = rows.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    change(next);
  };
  const append = () => {
    const id = input.current?.value;
    const exercise = exercises.find(e => e.id === id) ?? customs.find(c => c.id === id);
    if (!exercise || rows.length >= 20) return;
    const rec = "recommendation" in exercise ? exercise.recommendation : null;
    const row = makeRow({ exerciseId: exercise.id, exerciseName: exercise.name, bodyPart: "bodyPart" in exercise ? exercise.bodyPart : exercise.bodyParts[0],
      phase: "main", tracking: exercise.tracking, restSeconds: "restSeconds" in exercise ? exercise.restSeconds : exercise.recommendation.restSeconds,
      sets: rec?.sets ?? 1, weight: null, reps: exercise.tracking === "reps" ? rec?.reps ?? 10 : null,
      durationSeconds: exercise.tracking === "time" ? rec?.durationSeconds ?? 30 : null });
    change([...rows, row]);
    setExpanded(row.key);
  };
  const save = async (asCopy: boolean) => {
    if (!name.trim() || busy || !rows.length) return;
    if (!form.current?.checkValidity()) {
      const field = form.current?.querySelector<HTMLInputElement>("input:invalid");
      const key = field?.closest("details")?.dataset.row;
      if (key) setExpanded(key);
      requestAnimationFrame(() => form.current?.reportValidity());
      return;
    }
    setBusy(true); setError("");
    try {
      const saved = await onSave(name.trim(), rows.map(toItem), asCopy ? undefined : original);
      onSaved(saved);
    } catch (e) { setError(e instanceof Error ? e.message : "儲存失敗，內容已保留。"); }
    finally { setBusy(false); }
  };

  return <TrainingSheet title={copy ? "複製課表" : "編輯自訂課表"} className="template-editor" onClose={close}>
    <form ref={form} className="training-sheet__body editor-form" onSubmit={event => event.preventDefault()}>
      <fieldset disabled={busy}>
        <label>課表名稱<input aria-label="編輯課表名稱" maxLength={40} required value={name} onChange={e => { setName(e.target.value); setDirty(true); }} /></label>
        <p>編輯範本不會改動今天的訓練與歷史紀錄。點開動作調整每組內容。</p>
        {rows.map((row, i) => {
          const timed = row.tracking === "time";
          const hint = timed ? metricsFromNote(row.note) : {};
          return <details key={row.key} data-row={row.key} open={expanded === row.key}>
            <summary onClick={e => { e.preventDefault(); setExpanded(expanded === row.key ? null : row.key); }}>
              {i + 1}. {row.exerciseName}<small>{phaseLabels[row.phase ?? "main"]} · {row.entries.length} 組</small>
            </summary>
            <div className="editor-fields">
              <div className="row-tools">
                <button type="button" disabled={!i} onClick={() => move(i, i - 1)} aria-label="上移動作"><ArrowUp /></button>
                <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, i + 1)} aria-label="下移動作"><ArrowDown /></button>
                <button type="button" disabled={rows.length >= 20} onClick={() => {
                  const clone = makeRow(toItem(row));
                  change([...rows.slice(0, i + 1), clone, ...rows.slice(i + 1)]); setExpanded(clone.key);
                }}><Copy />複製此項</button>
                <button type="button" disabled={rows.length <= 1} onClick={() => change(rows.filter(r => r !== row))}><Trash2 />移除</button>
              </div>
              <div className="editor-pair">
                <label>階段<select value={row.phase} onChange={e => update(row, { phase: e.target.value as Row["phase"] })}>
                  {Object.entries(phaseLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
                <label>休息（秒）<input required type="number" min="0" max="3600" inputMode="numeric"
                  value={Number.isNaN(row.restSeconds) ? "" : row.restSeconds} onChange={e => update(row, { restSeconds: e.target.valueAsNumber })} /></label>
              </div>
              <label>動作說明<textarea rows={2} value={row.note ?? ""} maxLength={200} onChange={e => update(row, { note: e.target.value })} /></label>
              {row.entries.map((set, j) => <div key={j} className="editor-set">
                <div><strong>第 {j + 1} 組</strong><button type="button" disabled={row.entries.length <= 1} aria-label={`移除第 ${j + 1} 組`} onClick={() => update(row, { entries: row.entries.filter((_, n) => n !== j) })}><Trash2 size={16} /></button></div>
                <div className="editor-pair">
                  <label>{timed ? "時間（秒）" : "次數"}<input type="number" inputMode="numeric" min="1" max={timed ? 86400 : 1000} required
                    value={(timed ? set.durationSeconds : set.reps) ?? ""} onChange={e => dose(row, j, { [timed ? "durationSeconds" : "reps"]: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
                  <label>重量（kg）<input type="number" min="0" max="1000" step="any" inputMode="decimal" value={set.weight ?? ""} placeholder="選填" onChange={e => dose(row, j, { weight: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
                  {timed && <>
                    <label>坡度（%）<input type="number" min="-100" max="100" step="any" inputMode="decimal" placeholder="選填" value={set.inclinePercent ?? ""} onChange={e => dose(row, j, { inclinePercent: e.target.value === "" ? undefined : e.target.valueAsNumber })} /></label>
                    <label>速度（km/h）<input type="number" min="0" max="200" step="any" inputMode="decimal" placeholder="選填" value={set.speedKmh ?? ""} onChange={e => dose(row, j, { speedKmh: e.target.value === "" ? undefined : e.target.valueAsNumber })} /></label>
                  </>}
                </div>
                {hasMetrics(hint) && !hasMetrics(set) && <button type="button" onClick={() => dose(row, j, hint)}>從說明帶入坡度與速度</button>}
              </div>)}
              <button className="plan-add" type="button" disabled={row.entries.length >= 20} onClick={() => update(row, { entries: [...row.entries, { ...row.entries.at(-1)! }] })}><Plus size={16} />新增一組</button>
            </div>
          </details>;
        })}
        <div className="editor-append">
          <label>新增動作（{rows.length} / 20）<select ref={input}>
            <optgroup label="自訂動作">{customs.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
            <optgroup label="動作庫">{exercises.filter(e => !exerciseAliases[e.id]).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
          </select></label>
          <button type="button" disabled={rows.length >= 20} onClick={append}>加入範本</button>
        </div>
      </fieldset>
    </form>
    <footer className="training-sheet__footer">
      {error && <p className="sheet-warning" role="alert">{error}</p>}
      {confirmExit ? <><strong>放棄未儲存的修改？</strong><button onClick={onClose}>放棄修改</button><button className="primary-button" onClick={() => setConfirmExit(false)}>繼續編輯</button></> : <>
        {!copy && <button disabled={busy || !name.trim()} onClick={() => void save(true)}>另存副本</button>}
        <button className="primary-button" disabled={busy || !name.trim()} onClick={() => void save(copy)}>{busy ? "儲存中…" : copy ? "儲存副本" : "儲存變更"}</button>
      </>}
    </footer>
  </TrainingSheet>;
}
