import { useState } from "react";
import { ChevronDown, Plus, SlidersHorizontal } from "lucide-react";
import type { EquipmentSettings, ExerciseSetEntry, LoadBasis, Recording, SetDose, WeightUnit, WorkoutItem } from "../types";
import { PlateCalculator } from "./PlateCalculator";
import { basisNames, equipmentFor, isAssisted, isLevel, maxLoad, recordingNames, recordingOptions, supportsBasis } from "../lib/equipment";
import { doseSettings, gearBook, profileFor, rememberGear, reviseDose, type GearProfile } from "../lib/gearPreferences";
import { cardioFields, timedFields, type CardioKey } from "../lib/cardio";

export function ModeFields({ settings, timed, onChange }: {
  settings: EquipmentSettings; timed: boolean; onChange: (settings: EquipmentSettings) => void;
}) {
  const mode = settings.recording!;
  const update = (patch: EquipmentSettings) => onChange({ ...settings, ...patch });
  return <>
    <label>記錄類型<select value={mode} onChange={e => update({ recording: e.target.value as Recording })}>
      {recordingOptions(timed).map(key => <option key={key} value={key}>{recordingNames[key]}</option>)}
    </select></label>
    {!isLevel(mode) && mode !== "bodyweight" && <label>重量單位<select value={settings.unit ?? "kg"} onChange={e => update({ unit: e.target.value as WeightUnit })}>
      <option value="kg">kg 公斤</option><option value="lb">lb 磅</option>
    </select></label>}
    {supportsBasis(mode) && <label>重量記法<select value={settings.basis ?? ""} onChange={e => update({ basis: e.target.value as LoadBasis || undefined })}>
      <option value="">未指定</option>
      {(Object.keys(basisNames) as LoadBasis[]).map(key => <option key={key} value={key}>{basisNames[key]}</option>)}
    </select></label>}
  </>;
}

type GearProps = {
  item: WorkoutItem; scope: string; disabled: boolean;
  onApply: (entries: ExerciseSetEntry[]) => boolean;
};

export function GearControl({ item, scope, disabled, onApply }: GearProps) {
  const current = item.entries.find(e => !e.completed) ?? item.entries.at(-1)!;
  const settings = doseSettings(current, item);
  const mode = settings.recording!;
  const [book, setBook] = useState(() => gearBook(scope, item.exerciseId));
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const profile = profileFor(book, settings.machineId);
  const save = (next: GearProfile) => {
    try { setBook(rememberGear(scope, item.exerciseId, next)); setError(""); }
    catch { setError("無法記住器材偏好，這次的訓練仍可使用。"); }
  };
  const apply = (next: GearProfile) => {
    const updated = item.entries.map(entry => entry.completed ? entry : reviseDose(entry, item, next));
    const clearing = item.entries.some((entry, i) => {
      const target = updated[i];
      return entry.weight != null && target.weight == null || entry.rightWeight != null && target.rightWeight == null ||
        Object.keys(cardioFields).some(k => entry[k as CardioKey] != null && target[k as CardioKey] == null);
    });
    if (clearing && !window.confirm("切換後會清除未完成組中不相容的數值。要繼續嗎？")) return;
    if (!onApply(updated)) return;
    const first = updated.find(e => !e.completed);
    save({ ...next, ...(first ? doseSettings(first, item) : {}) });
    setName("");
  };
  const machines = book.profiles.filter(p => p.machineId);
  if (profile.machineId && !machines.some(p => p.machineId === profile.machineId)) machines.push(profile);
  const equipment = equipmentFor(item.exerciseId);
  const barbell = equipment === "槓鈴" || equipment === "曲槓" || equipment === "史密斯機" ||
    (!equipment && /槓鈴|曲槓|史密斯|barbell|smith|EZ bar/i.test(item.exerciseName));
  return <><details className="gear-control">
    <summary><SlidersHorizontal size={17} /><span>器材與記法<small>{[recordingNames[mode], settings.basis && basisNames[settings.basis],
      settings.unit, settings.machineId && profile.name, profile.seat && "座椅 " + profile.seat, profile.grip].filter(Boolean).join(" · ")}</small></span><ChevronDown size={17} /></summary>
    <fieldset disabled={disabled || !item.entries.some(e => !e.completed)} className="gear-grid">
      <ModeFields settings={settings} timed={item.tracking === "time"} onChange={s => apply({ ...profile, ...s })} />
      <label>使用機台<select value={settings.machineId ?? ""} onChange={e => {
        const target = profileFor(book, e.target.value || undefined);
        apply({ ...settings, ...target, machineId: target.machineId });
      }}>
        <option value="">未指定機台</option>
        {machines.map(m => <option key={m.machineId} value={m.machineId}>{m.name}</option>)}
      </select></label>
      <div className="gear-add">
        <label>機台暱稱<input maxLength={24} placeholder="例如 健身房 A 機" value={name} onChange={e => setName(e.target.value)} /></label>
        <button type="button" disabled={!name.trim() || machines.some(m => m.name === name.trim())}
          onClick={() => apply({ ...settings, machineId: crypto.randomUUID(), name: name.trim() })}><Plus size={16} />新增機台</button>
      </div>
      <label>座椅／靠墊<input maxLength={32} placeholder="例如 4 格" value={profile.seat ?? ""}
        onChange={e => save({ ...profile, seat: e.target.value })} /></label>
      <label>握把／器材備忘<input maxLength={40} placeholder="例如 窄握把" value={profile.grip ?? ""}
        onChange={e => save({ ...profile, grip: e.target.value })} /></label>
    </fieldset>
    <p>套用到未完成的組數。公斤與磅會換算，等級依機台標示填寫。暱稱與器材備忘只保存在這台裝置。</p>
  </details>
    {barbell && mode === "weight" && (!settings.basis || settings.basis === "total") &&
      <PlateCalculator key={[settings.machineId, settings.unit].join(":")} profile={profile} unit={settings.unit ?? "kg"}
        target={current.weight} defaultBar={equipment === "槓鈴"} disabled={disabled || current.completed}
        onSave={save} onApply={weight => onApply(item.entries.map(e => e === current ? { ...e, weight } : e))} />}
    {error && <p role="alert">{error}</p>}
  </>;
}

export function CardioFields({ mode, values, onChange, initial }: {
  mode: keyof typeof timedFields; values: SetDose; onChange: (patch: Partial<SetDose>) => void; initial?: GearProfile;
}) {
  const [speed, setSpeed] = useState<"speedKmh" | "speedMph" | "level">(values.speedMph != null ? "speedMph" :
    values.level != null ? "level" : values.speedKmh != null ? "speedKmh" : initial?.speedUnit ?? "speedKmh");
  const [slope, setSlope] = useState<"inclinePercent" | "inclineLevel">(values.inclineLevel != null ? "inclineLevel" :
    values.inclinePercent != null ? "inclinePercent" : initial?.slopeUnit ?? "inclinePercent");
  const set = (patch: Partial<SetDose>) => onChange({ ...patch, metricsSource: "manual" });
  return <>
    {mode === "treadmill" && <label>速度單位<select value={speed} onChange={e => {
      const unit = e.target.value as typeof speed;
      const current = values[speed];
      const converted = current == null || unit === "level" || speed === "level" ? undefined :
        Number((unit === "speedMph" ? current / 1.609344 : current * 1.609344).toFixed(3));
      set({ speedKmh: undefined, speedMph: undefined, level: undefined, [unit]: converted });
      setSpeed(unit);
    }}><option value="speedKmh">km/h</option><option value="speedMph">mph</option><option value="level">機台等級</option></select></label>}
    {(mode === "treadmill" || mode === "elliptical") && <label>坡度單位<select value={slope} onChange={e => {
      set({ inclinePercent: undefined, inclineLevel: undefined });
      setSlope(e.target.value as typeof slope);
    }}><option value="inclinePercent">百分比 %</option><option value="inclineLevel">機台等級</option></select></label>}
    {timedFields[mode].map(key => {
      if (mode === "treadmill" && ["speedKmh", "speedMph", "level"].includes(key) && key !== speed) return null;
      if ((key === "inclinePercent" || key === "inclineLevel") && key !== slope) return null;
      const [label, unit, min, max] = cardioFields[key];
      return <label key={key}>{key === "level" && mode === "treadmill" ? "速度" : label}（{unit}）
        <input type="number" name={key} min={min} max={max} step="any" inputMode="decimal" placeholder="選填"
          value={values[key] ?? ""} onChange={e => set({ [key]: e.target.value === "" ? undefined : e.target.valueAsNumber })} />
      </label>;
    })}
  </>;
}

export function LoadFields({ set, mode, onChange }: { set: SetDose; mode: Recording; onChange: (patch: Partial<SetDose>) => void }) {
  const unit = set.unit ?? "kg";
  if (mode === "bodyweight") return null;
  if (isLevel(mode)) return <label>{recordingNames[mode]}<input type="number" min="0" max="1000" step="any" inputMode="decimal"
    value={set.level ?? ""} onChange={e => onChange({ level: e.target.value === "" ? undefined : e.target.valueAsNumber })} /></label>;
  const split = set.basis === "split";
  return <>
    <label>{split ? "左側重量" : isAssisted(mode) ? "輔助減重" : "重量"}（{unit}）<input type="number" min="0" max={maxLoad(unit)} step="any" inputMode="decimal"
      value={set.weight ?? ""} placeholder="選填" onChange={e => onChange({ weight: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
    {split && <>
      <label>右側次數<input type="number" min="1" max="1000" required inputMode="numeric" value={set.rightReps ?? ""}
        onChange={e => onChange({ rightReps: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
      <label>右側重量（{unit}）<input type="number" min="0" max={maxLoad(unit)} step="any" inputMode="decimal" value={set.rightWeight ?? ""}
        onChange={e => onChange({ rightWeight: e.target.value === "" ? null : e.target.valueAsNumber })} /></label>
    </>}
  </>;
}
