import { useMemo, useState } from "react";
import { ChartNoAxesColumn } from "lucide-react";
import { ClubPhoto, Credit } from "./ClubPhoto";
import { PersonalBest } from "./PersonalBest";
import { BodyMassPanel } from "./BodyMassPanel";
import { personalRecords } from "../lib/trainingStats";
import { fourWeeks } from "../lib/fourWeeks";
import { progressOverview } from "../lib/progress";
import { gearBook, profileFor } from "../lib/gearPreferences";
import { basisNames, isLevel, recordingNames, round } from "../lib/equipment";
import { durationLabel } from "../lib/cardio";
import type { Checkin, ProgressOverview } from "../types";

const metrics = {
  days: ["訓練日", "天"], minutes: ["紀錄時長", "分鐘"], sets: ["完成組數", "組"], sessions: ["打卡", "場"],
} as const;
type Metric = keyof typeof metrics;
const shortDate = (date: string) => date.slice(5).replace("-", "/");

export function ProgressPanel({ history, overview, loading, error, scope }: {
  scope: string;
  history: Checkin[]; overview: ProgressOverview | null; loading: boolean; error: boolean;
}) {
  const [metric, setMetric] = useState<Metric>("days");
  const [movementId, setMovementId] = useState("");
  const lifetime = useMemo(() => overview ?? progressOverview(history), [overview, history]);
  const { weeks, movements } = useMemo(() => overview?.recent ?? fourWeeks(history), [overview, history]);
  const max = metric === "days" ? 7 : Math.max(1, ...weeks.map(week => week[metric]));
  const records = useMemo(() => overview?.records ?? personalRecords(history), [overview, history]);
  const selected = records.groups.find(g => g.key === movementId) ?? records.groups[0];
  const movement = movements.find(m => m.id === selected?.key);
  const hasDistance = movement?.weeks.some(w => w.meters != null);
  const hasVolume = movement?.weeks.some(w => w.kg != null);
  const peak = movement?.weeks.some(week => week.peak || week.rightPeak || week.levelPeak);
  const total = weeks.reduce((sum, week) => sum + week[metric], 0);
  if (error) return <p role="alert">個人紀錄未載入，請重試後再查看進度。</p>;
  if (loading && !history.length && !overview) return <p role="status">正在整理你的訓練紀錄…</p>;
  if (!lifetime.sessionCount && !records.groups.length && !loading) {
    return <div className="progress-start">
      <figure>
        <ClubPhoto name="bell" sizes="(max-width: 760px) 76vw, 396px" />
        <figcaption><Credit name="bell" /></figcaption>
      </figure>
      <h3>從第一次打卡開始</h3>
      <p>打卡後，這裡會整理近四週的訓練天數、時間和完成組數。記下每一組，就能追蹤各個動作的進步。</p>
      <BodyMassPanel scope={scope} />
    </div>;
  }
  return <div className="progress-dashboard">
    <section className="report-weeks">
      <div className="report-heading"><h3>近四週</h3><span>{shortDate(weeks[0].start)} – {shortDate(weeks[3].end)} · 含今天</span></div>
      <div className="report-switch" aria-label="選擇比較項目">
        {(Object.keys(metrics) as Metric[]).map(id => <button key={id} aria-pressed={metric === id} onClick={() => setMetric(id)}>{metrics[id][0]}</button>)}
      </div>
      <div className="report-total" aria-live="polite"><strong>{total}</strong> {metrics[metric][1]}<span>最近 28 天</span></div>
      {weeks.map(week => <div className="week-bar" key={week.start}>
        <span>{shortDate(week.start)}–{shortDate(week.end)}</span>
        <div aria-hidden="true"><i style={{ width: (week[metric] / max * 100) + "%" }} /></div>
        <b>{week[metric]} {metrics[metric][1]}</b>
      </div>)}
      <p className="report-hint">每列為連續 7 天。一天打卡多次只算 1 個訓練日。紀錄時長只統計打卡時填寫的分鐘數。</p>
    </section>
    {selected ? <section className="report-movement">
      <label>動作趨勢<select value={selected.key} onChange={event => setMovementId(event.target.value)}>
        {records.groups.map(m => <option key={m.key} value={m.key}>{[m.name, recordingNames[m.mode], m.basis && basisNames[m.basis],
          m.machineId && profileFor(gearBook(scope, m.exerciseId ?? m.name), m.machineId).name].filter(Boolean).join(" · ")}</option>)}
      </select></label>
      {movement ? <>
      <table><thead><tr><th>日期</th><th>組數</th><th>{movement.timed ? "合計時間" : "總次數"}</th>
        {hasDistance && <th>距離{movement.mode === "treadmill" && "估算"}</th>}
        {peak && <th>{movement.assisted ? "最少輔助" : isLevel(movement.mode) ? "最高等級" : "最高負重"}</th>}</tr></thead>
        <tbody>{weeks.map((week, i) => {
          const point = movement.weeks[i];
          return <tr key={week.start}><th>{shortDate(week.start)} 起</th><td>{point.sets}</td>
            <td>{point.sets ? movement.timed ? durationLabel(point.seconds) : point.reps + " 次" : "—"}</td>
            {hasDistance && <td>{point.meters == null ? "—" : round(point.meters, 1) + " m" + (point.missingMeters ? "*" : "")}</td>}
            {peak && <td>{point.levelPeak ? point.levelPeak.level + " 級 × " + point.levelPeak.reps :
              point.peak || point.rightPeak ? <>
                {point.peak && <span>{movement.basis === "split" && "左 "}{movement.assisted && point.peak.kg > 0 && "−"}{round(point.peak.kg, 3)} kg × {point.peak.reps}</span>}
                {point.rightPeak && <span> 右 {point.rightPeak.kg} kg × {point.rightPeak.reps}</span>}
              </> : "—"}</td>}
          </tr>;
        })}</tbody>
      </table>
      {hasVolume && <div className="volume-strip">近四週訓練量 {round(movement.weeks.reduce((n, w) => n + (w.kg ?? 0), 0))} kg
        {movement.weeks.some(w => w.omitted) && "（部分組數）"}</div>}
      {hasDistance && movement.weeks.some(w => w.missingMeters) && <p className="report-hint">* 僅計算有距離或速度單位的組數。</p>}
      <p className="report-hint">{movement.timed ? "合計時間只計入已完成的動作秒數，不含休息。" :
        movement.assisted ? "輔助越大通常越省力，表中顯示當週最少輔助的一組。" :
        "只比較相同機台與記法的完成組。磅換算為公斤，等級分開比較，左右分開時各側分別取最高值。"}</p>
      </> : <p className="report-hint">近四週沒有這個動作的紀錄。</p>}
      <PersonalBest group={selected} key={selected.key} />
    </section> : <div className="progress-empty"><ChartNoAxesColumn size={26} />近四週還沒有逐組紀錄。完成動作並打卡後，就能查看動作趨勢。</div>}
    <h3>全部紀錄</h3>
    <div className="progress-stat-grid">
      <article><strong>{lifetime.trainingDays}</strong><span>訓練日數</span></article>
      <article><strong>{lifetime.sessionCount}</strong><span>打卡筆數</span></article>
      <article><strong>{lifetime.totalSets}</strong><span>完成組數</span></article>
      <article><strong>{lifetime.totalMinutes}</strong><span>紀錄分鐘</span></article>
    </div>
    {records.counted > 0 && <div className="volume-strip">累計外加訓練量 {records.volumeKg.toLocaleString("zh-TW")} kg
      <p className="report-hint">計入 {records.counted} 組{records.omitted > 0 && "，另有 " + records.omitted + " 組未計入"}。自重、輔助、等級、計時組及重量記法不明的啞鈴不納入。</p>
    </div>}
    <BodyMassPanel scope={scope} />
    <section className="progress-favorite"><span>最常練習</span><strong>{lifetime.favorite}</strong></section>
  </div>;
}
