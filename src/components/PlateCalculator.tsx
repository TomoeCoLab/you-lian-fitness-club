import { useMemo, useState } from "react";
import { Calculator, Minus, Plus } from "lucide-react";
import type { WeightUnit } from "../types";
import { convert, kilograms, maxLoad, round } from "../lib/equipment";
import type { GearProfile } from "../lib/gearPreferences";
import { loadedTotal, parsePlates, platePlan } from "../lib/plates";

export function PlateCalculator({ unit, profile, onSave, onApply, target, defaultBar, disabled }: {
  unit: WeightUnit; profile: GearProfile; target: number | null; defaultBar: boolean; disabled: boolean;
  onSave: (profile: GearProfile) => void; onApply: (total: number) => boolean;
}) {
  const display = (n: number) => round(convert(n, "kg", unit));
  const [bar, setBar] = useState(() => profile.barKg != null ? String(display(profile.barKg)) : defaultBar ? unit === "lb" ? "45" : "20" : "");
  const [available, setAvailable] = useState(() => (profile.platesKg?.map(display) ??
    (unit === "kg" ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5])).join(", "));
  const [goal, setGoal] = useState(target == null ? "" : String(round(target)));
  const [reverse, setReverse] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState("");
  const sizes = useMemo(() => parsePlates(available), [available]);
  const validBar = bar !== "" && Number(bar) >= 0 && Number(bar) <= 300 && Number(bar) === round(Number(bar));
  const plan = useMemo(() => !goal || !sizes || !validBar || Number(goal) > maxLoad(unit) ? null :
    platePlan(Number(goal), Number(bar), sizes), [goal, bar, sizes, validBar, unit]);
  const manual = sizes?.map(size => ({ size, count: counts[size] ?? 0 })) ?? [];
  const side = reverse ? manual.filter(p => p.count > 0) : plan?.side;
  const total = sizes && validBar && side ? loadedTotal(Number(bar), side) : null;
  const remember = () => {
    if (!sizes || !validBar) return;
    onSave({ ...profile, barKg: kilograms(Number(bar), unit), platesKg: sizes.map(n => kilograms(n, unit)) });
  };
  return <details className="plate-calculator" onChange={() => setStatus("")}>
    <summary><Calculator size={17} />配槓計算器</summary>
    <div className="plate-tabs">
      <button type="button" aria-pressed={!reverse} onClick={() => { setStatus(""); setReverse(false); }}>總重算槓片</button>
      <button type="button" aria-pressed={reverse} onClick={() => { setStatus(""); setReverse(true); }}>槓片算總重</button>
    </div>
    <div className="gear-grid">
      <label>空槓（{unit}）<input type="number" min="0" max="300" step="0.01" inputMode="decimal" placeholder="依標示填寫"
        value={bar} onChange={e => setBar(e.target.value)} /></label>
      {!reverse && <label>目標總重（{unit}）<input type="number" inputMode="decimal" min="0" max={maxLoad(unit)} step="0.01"
        value={goal} placeholder="含槓重" onChange={e => setGoal(e.target.value)} /></label>}
      <label className="plate-sizes">可用槓片（{unit}，用逗號分隔）
        <input value={available} maxLength={100} onChange={e => { setAvailable(e.target.value); setCounts({}); }} /></label>
    </div>
    <p>請確認空槓標示。左右對稱，每種重量按有足夠對數計算。</p>
    {!sizes && <p role="alert">填入 1 到 16 種重量，範圍 0.25～200，最多兩位小數。</p>}
    {!validBar && <p role="alert">請填寫 0～300 的空槓重量，最多兩位小數。</p>}
    {!reverse && goal && sizes && validBar && !plan && <p role="alert">總重需至少等於槓重，請核對重量和小數位數。</p>}
    {reverse && <div className="plate-counts">{manual.map(({ size, count }) => <div key={size}>
      <span>{size} {unit}</span>
      <button type="button" aria-label={"每側減少 " + size + " " + unit} disabled={!count}
        onClick={() => setCounts({ ...counts, [size]: count - 1 })}><Minus size={16} /></button>
      <b>{count}</b>
      <button type="button" aria-label={"每側增加 " + size + " " + unit} disabled={count >= 100}
        onClick={() => setCounts({ ...counts, [size]: count + 1 })}><Plus size={16} /></button>
    </div>)}</div>}
    {total != null && side && <div className="plate-result" aria-live="polite">
      <strong>{!reverse && !plan?.exact ? "不超過目標可配 " : "總重 "}{total} {unit}</strong>
      <span>{side.length ? "每側 " + side.map(p => p.size + " " + unit + " × " + p.count).join(" ＋ ") : "空槓，兩側免加槓片"}</span>
    </div>}
    <div className="plate-buttons">
      <button type="button" className="gear-action" disabled={!validBar || !sizes} onClick={() => { remember(); setStatus("已記住空槓和槓片。"); }}>記住設定</button>
      <button type="button" className="gear-action" disabled={disabled || total == null || total > maxLoad(unit)} onClick={() => {
        if (total != null && onApply(total)) { remember(); setStatus("已填入下一組，並記住空槓和槓片。"); }
      }}>帶入下一組</button>
    </div>
    <p role="status">{status}</p>
  </details>;
}
