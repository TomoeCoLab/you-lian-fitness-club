import { useId } from "react";
import { Check, Plus, Star } from "lucide-react";

type MovementRowProps = {
  name: string;
  meta: string;
  active?: boolean;
  added: boolean;
  favorite: boolean;
  stale: boolean;
  onOpen: () => void;
  onFavorite: () => void;
  onAdd: () => void;
  custom?: boolean;
};

/** The guide and a custom movement share the same targets and action order. */
export function MovementRow({ name, meta, active, added, favorite, stale, onOpen, onFavorite, onAdd, custom }: MovementRowProps) {
  const description = useId();
  return (
    <div className={`exercise-list-row${active ? " exercise-list-row--active" : ""}${custom ? " custom-movement-row" : ""}`}>
      <div className="movement-name">
        <button className="exercise-row-guide" disabled={custom && stale} aria-current={active || undefined}
          aria-describedby={description}
          aria-label={custom ? (added ? "在課表查看" : "選用自訂動作") + name : "查看" + name + "指引"} onClick={onOpen}>
          <strong>{name}</strong>
        </button>
        <small id={description}>{meta}</small>
      </div>
      <button className="movement-favorite" aria-label={"收藏" + name} aria-pressed={favorite} onClick={onFavorite}>
        <Star size={19} fill={favorite ? "currentColor" : "none"} />
      </button>
      <button className="exercise-row-add" aria-label={(added ? "已加入" : "加入") + name} disabled={added || stale} onClick={onAdd}>
        {added ? <Check size={17} /> : <Plus size={17} />}<span>{added ? "已加入" : "加入"}</span>
      </button>
    </div>
  );
}
