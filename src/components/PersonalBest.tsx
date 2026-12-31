import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { durationLabel } from "../lib/cardio";
import { isAssisted, round } from "../lib/equipment";
import { recordUnit, type RecordGroup } from "../lib/trainingStats";

export function PersonalBest({ group }: { group: RecordGroup }) {
  const [expanded, setExpanded] = useState(false);
  const [rightSide, setRightSide] = useState(!group.load && !!group.rightLoad);
  const unit = recordUnit(group.mode);
  const strength = !!(group.load || group.rightLoad);
  const timed = !!group.longest;
  const best = [
    group.load && { title: isAssisted(group.mode) ? "最少輔助" : unit === "級" ? "最高阻力" : group.basis === "split" ? "左側最高" : "最高負重",
      date: group.load.date, value: (isAssisted(group.mode) && unit === "kg" && group.load.value ? "−" : "") +
        group.load.value + " " + unit + " × " + group.load.reps + " 次" },
    group.rightLoad && { title: "右側最高", date: group.rightLoad.date, value: group.rightLoad.value + " kg × " + group.rightLoad.reps + " 次" },
    group.mostReps && { title: "單組最多", date: group.mostReps.date, value: group.mostReps.value + " 次" },
    group.maxVolume && { title: "單次最高訓練量", date: group.maxVolume.date, value: group.maxVolume.value.toLocaleString("zh-TW") + " kg" },
    group.longest && { title: "單次最長", date: group.longest.date, value: durationLabel(group.longest.value) },
    group.farthest && { title: group.mode === "treadmill" ? "單次最遠估算" : "單次最遠", date: group.farthest.date,
      value: group.farthest.value.toLocaleString("zh-TW") + " m" },
  ];
  const split = group.basis === "split" && strength;
  const quantity = (p: RecordGroup["recent"][number]) => timed ? p.seconds : !strength ? p.reps : rightSide ? p.rightLoad : p.load;
  const max = Math.max(1, ...group.recent.map(p => quantity(p) ?? 0));
  return <section className="records-view" aria-label="個人最佳">
    <header><h3>個人最佳</h3><span>全部 {group.sessions} 場</span></header>
    {!best.some(Boolean) && <p className="report-hint">還沒有可比較的數值。完成後填入負重或器材等級，就能在這裡查看。</p>}
    <div className="record-peaks">
      {best.map(record => record && <div key={record.title}>
        <span>{record.title}</span><strong>{record.value}</strong><time>{record.date}</time>
      </div>)}
    </div>
    <button className="trend-toggle" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
      最近 {group.recent.length} 場 · {timed ? "訓練時間" : !strength ? "總次數" : isAssisted(group.mode) ? "最少輔助" : unit === "級" ? "最高阻力" : "最高負重"}<ChevronDown size={18} />
    </button>
    {expanded && split && <label>趨勢側別<select value={rightSide ? "right" : "left"} onChange={e => setRightSide(e.target.value === "right")}>
      <option value="left">左側負重</option><option value="right">右側負重</option>
    </select></label>}
    {expanded && <div className="record-timeline">
      {group.recent.map((point, i) => {
        const n = quantity(point);
        return <div key={i}>
          <time>{point.date}</time>
          <div aria-hidden="true"><i style={{ width: 100 * (n ?? 0) / max + "%" }} /></div>
          <strong>{n == null ? "—" : timed ? durationLabel(n) :
            (isAssisted(group.mode) && unit === "kg" && n > 0 ? "−" : "") + n + " " + (strength ? unit : "次")}</strong>
          <small>{[point.sets + " 組", point.reps ? point.reps + " 次" : "",
            point.kg != null && "訓練量 " + round(point.kg) + " kg" + (point.missing ? "（部分）" : ""),
            point.distance != null && (group.mode === "treadmill" ? "估算 " : "") + point.distance + " m" + (point.partialDistance ? "（部分）" : "")].filter(Boolean).join(" · ")}</small>
        </div>;
      })}
    </div>}
    <p className="report-hint">同個動作依機台、輔助或加重、左右記法分開比較。單次訓練量與距離只比較資料完整的場次。</p>
  </section>;
}
