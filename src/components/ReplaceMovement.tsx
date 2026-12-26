import { useMemo, useState } from "react";
import { ArrowRightLeft, ChevronRight } from "lucide-react";
import { TrainingSheet } from "./TrainingSheet";
import { equipmentOptions } from "../data/exercises";
import type { GuideExercise, WorkoutItem } from "../types";
import { substitutionChoices } from "../lib/substitution";
import { equipmentGuidance } from "../lib/exerciseGuidance";
import { weightLabel } from "../lib/weightLabel";

export function ReplaceMovement({ item, onReplace, onClose }: {
  item: WorkoutItem; onReplace: (target: GuideExercise, kg: number | null) => void; onClose: () => void;
}) {
  const options = useMemo(() => substitutionChoices(item), [item]);
  const [group, setGroup] = useState(options.some(o => o.similar) ? "similar" : "part");
  const [equipment, setEquipment] = useState("全部");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<GuideExercise>();
  const [kg, setKg] = useState("");
  const [skip, setSkip] = useState(false);
  const [error, setError] = useState("");
  const completed = item.entries.filter(e => e.completed).length;
  const count = item.entries.length - completed;
  const filtered = options.filter(o => group === "similar" ? o.similar : group === "part" ? o.samePart : true);
  const visible = filtered.filter(({ exercise: e }) => (equipment === "全部" || e.equipment === equipment)
    && (e.name + e.equipment + e.id).toLowerCase().includes(query.trim().toLowerCase()));
  const ready = skip || (kg !== "" && Number.isFinite(Number(kg)) && Number(kg) >= 0 && Number(kg) <= 1000);
  const replace = () => {
    if (!target || !ready) return;
    try { onReplace(target, skip ? null : Number(kg)); }
    catch (e) { setError(e instanceof Error ? e.message : "替換失敗，請稍後再試。"); }
  };

  return <TrainingSheet title="替換動作" onClose={onClose} className="replace-sheet">
    <div className="training-sheet__body replace-body">
      <strong>{item.exerciseName} · 剩 {count} 組</strong>
      <p>只替換今天未完成的組。{completed ? `已完成的 ${completed} 組會保留在原動作。` : ""}原課表不變。</p>
      {target ? <section className="replace-confirm">
        <h3><ArrowRightLeft size={20} />{target.name}</h3>
        <p>{target.equipment} · {target.difficulty} · {count} 組 × {target.tracking === "time" ? target.recommendation.durationSeconds + " 秒" : target.recommendation.reps + " 次"} · 休息 {target.recommendation.restSeconds} 秒</p>
        <p>{target.summary}</p>
        <p>{equipmentGuidance(target).weight}</p>
        <label>重新確認重量（kg）<input aria-label="替換動作重量" type="number" inputMode="decimal" min="0" max="1000" step="any" value={kg} disabled={skip} onChange={e => setKg(e.target.value)} placeholder="不沿用原重量" /></label>
        <label className="check-option"><input type="checkbox" checked={skip} onChange={e => { setKg(""); setSkip(e.target.checked); }} />不填重量（{weightLabel(null, target.equipment)}）</label>
        {error && <p role="alert">{error}</p>}
      </section> : <>
        <div className="replace-controls">
          <label>動作範圍<select value={group} onChange={e => { setGroup(e.target.value); setEquipment("全部"); }}>
            <option value="similar">相近動作模式</option><option value="part">同部位 · {item.bodyPart}</option><option value="all">全部{item.tracking === "time" ? "計時" : "計次"}動作</option>
          </select></label>
          <label>可用器材<select value={equipment} onChange={e => setEquipment(e.target.value)}>
            {equipmentOptions.filter(e => e === "全部" || filtered.some(o => o.exercise.equipment === e)).map(e => <option key={e}>{e}</option>)}
          </select></label>
        </div>
        <input aria-label="搜尋替代動作" placeholder="搜尋替代動作" type="search" value={query} onChange={e => setQuery(e.target.value)} />
        {group !== "similar" && <p>同部位的訓練目標可能不同，請確認動作適合自己。</p>}
        {!visible.length && <p>找不到符合的動作。可以放寬範圍或更換器材。</p>}
        {visible.map(({ exercise: e }) => <button key={e.id} className="replace-option" onClick={() => setTarget(e)}>
          <span><strong>{e.name}</strong><small>{e.equipment} · {e.difficulty}</small></span><ChevronRight size={18} />
        </button>)}
      </>}
    </div>
    {target && <footer className="training-sheet__footer"><button onClick={() => { setTarget(undefined); setKg(""); setSkip(false); setError(""); }}>重新選擇</button><button className="primary-button" onClick={replace} disabled={!ready}>確認替換</button></footer>}
  </TrainingSheet>;
}
