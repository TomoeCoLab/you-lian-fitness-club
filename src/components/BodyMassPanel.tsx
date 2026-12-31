import { useState } from "react";
import { LockKeyhole, Trash2 } from "lucide-react";
import type { WorkoutItem } from "../types";
import { measurements, massOn, theoreticalLoad, updateMass, validMeasurement } from "../lib/bodyMass";
import { todayKey } from "../lib/date";

export function BodyMassPanel({ scope, item }: { scope: string; item?: WorkoutItem }) {
  const [rows, setRows] = useState(() => measurements(scope));
  const [date, setDate] = useState(todayKey);
  const [kg, setKg] = useState("");
  const [message, setMessage] = useState("");
  const recent = massOn(rows, todayKey());
  const save = (day: string, value: number | null) => {
    try {
      setRows(updateMass(scope, day, value));
      setMessage(value == null ? "已移除這筆體重。" : "已儲存在這台裝置。");
      setKg("");
    } catch { setMessage("無法寫入，請檢查日期、體重與瀏覽器空間。"); }
  };
  return <details className="private-mass">
    <summary><LockKeyhole size={16} />{item ? "估算自重負荷" : "我的體重紀錄"}<span>選填 · 僅本機</span></summary>
    <p>只保存在此瀏覽器的目前帳號，清除網站資料會一併刪除。不會放進打卡、Discord、AI 提示詞或匯出檔。</p>
    {recent && <strong>最近一次 {recent.date} · {recent.kg} kg</strong>}
    {recent && item && <div className="private-load">
      {item.entries.map((e, i) => {
        const n = theoreticalLoad(recent.kg, e, item.exerciseId, item.exerciseName);
        return <div key={e.id}>第 {i + 1} 組 <strong>{n == null ? "無法估算" : "約 " + n + " kg"}</strong></div>;
      })}
      <p>按最近體重加上負重或扣除輔助量。實際受力受支撐點、姿勢和滑輪倍率影響，估算不納入訓練量與個人最佳。</p>
    </div>}
    <div className="gear-grid">
      <label>量測日期<input type="date" value={date} max={todayKey()} onChange={e => setDate(e.target.value)} /></label>
      <label>體重（kg）<input type="number" min="0.01" max="1000" step="0.01" inputMode="decimal" placeholder="選填"
        value={kg} onChange={e => setKg(e.target.value)} /></label>
    </div>
    <button type="button" className="gear-action" onClick={() => save(date, Number(kg))}
      disabled={!validMeasurement({ date, kg: Number(kg) })}>{rows.some(m => m.date === date) ? "更新當日體重" : "儲存體重"}</button>
    <p role="status">{message}</p>
    {!!rows.length && <ul>{rows.map(m => <li key={m.date}><span>{m.date}</span><strong>{m.kg} kg</strong>
      <button type="button" aria-label={"刪除 " + m.date + " 體重"} onClick={() => {
        if (window.confirm("確定刪除 " + m.date + " 的體重紀錄嗎？")) save(m.date, null);
      }}><Trash2 size={16} /></button>
    </li>)}</ul>}
  </details>;
}
