import { useState } from "react";
import { bodyParts, equipmentOptions } from "../data/exercises";
import type { BodyPart, CustomExercise, Equipment, GuideExercise } from "../types";
import { EquipmentIcon } from "./EquipmentIcon";
import { TrainingSheet } from "./TrainingSheet";

type Part = "全部" | BodyPart;
type Gear = "全部" | Equipment;
type FilterProps = {
  candidates: GuideExercise[];
  customCandidates: CustomExercise[];
  initialPart: Part;
  initialGear: Gear;
  onApply: (part: Part, gear: Gear) => void;
  onClose: () => void;
};

// Use the same predicate for the list, preview count and the sheet's equipment index.
export function filterMovements(candidates: GuideExercise[], customCandidates: CustomExercise[], bodyPart: Part, equipment: Gear) {
  const filtered = candidates.filter(e => (bodyPart === "全部" || e.bodyParts.includes(bodyPart))
    && (equipment === "全部" || e.equipment === equipment || (equipment === "徒手" && e.equipment === "瑜珈墊")));
  const filteredCustom = equipment === "全部"
    ? customCandidates.filter(item => bodyPart === "全部" || item.bodyPart === bodyPart)
    : [];
  return { filtered, filteredCustom, totalResults: filtered.length + filteredCustom.length };
}

/** Draft locally. Dismissing by swiping, Esc or Back leaves the current list in place. */
export function MovementFilters({ candidates, customCandidates, initialPart, initialGear, onApply, onClose }: FilterProps) {
  const [part, setPart] = useState<Part>(initialPart);
  const [gear, setGear] = useState<Gear>(initialGear);
  const counts = new Map(equipmentOptions.map(option => [option, filterMovements(candidates, customCandidates, part, option).totalResults]));
  const count = counts.get(gear) ?? 0;

  return <TrainingSheet title="篩選動作" className="movement-filter-sheet" onClose={onClose}>
    <div className="training-sheet__body">
      <fieldset>
        <legend>部位</legend>
        <div className="filter-list">
          {bodyParts.map(option => <button key={option} aria-pressed={part === option} onClick={() => setPart(option)}>{option}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>器材</legend>
        <div className="equipment-sheet-grid">
          {equipmentOptions.map(option => (
            <button key={option} className="equipment-card" aria-pressed={gear === option} onClick={() => setGear(option)}>
              <EquipmentIcon equipment={option} size={36} />
              <span>{option}</span>
              <small>{counts.get(option)} 動作</small>
            </button>
          ))}
        </div>
      </fieldset>
    </div>
    <footer className="training-sheet__footer">
      <button onClick={() => { setPart("全部"); setGear("全部"); }}>重設篩選</button>
      <button className="primary-button" onClick={() => onApply(part, gear)}>
        <span aria-live="polite">顯示 {count} 個動作</span>
      </button>
    </footer>
  </TrainingSheet>;
}
