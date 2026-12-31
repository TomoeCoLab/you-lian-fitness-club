import { equipmentOptions } from "../data/exercises";
import type { Equipment } from "../types";
import { EquipmentIcon } from "./EquipmentIcon";

type Option = "全部" | Equipment;
type EquipmentIndexProps = {
  counts: Map<Option, number>;
  value: Option;
  onChange: (value: Option) => void;
  inSheet?: boolean;
};

export function EquipmentIndex({ counts, value, onChange, inSheet }: EquipmentIndexProps) {
  return (
    <div className={inSheet ? "training-sheet__body equipment-sheet-grid" : "equipment-visual-grid"}>
      {equipmentOptions.map(option => (
        <button key={option} className={value === option ? "equipment-card equipment-card--active" : "equipment-card"}
          aria-pressed={value === option} onClick={() => onChange(option)}>
          <EquipmentIcon equipment={option} size={36} />
          <span>{option}</span>
          <small>{counts.get(option)} 動作</small>
        </button>
      ))}
    </div>
  );
}
