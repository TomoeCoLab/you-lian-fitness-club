import { ChevronDown, ChevronRight, Trash2, X, Star, Copy, PencilLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockAppForModal, trapTabKey } from "../lib/modal";
import { ProgressPanel } from "./ProgressPanel";
import { TemplateEditor } from "./TemplateEditor";
import { useDialogBack } from "../lib/useDialogBack";
import { loadProgramPreferences, storeProgramPreferences } from "../lib/programPreferences";
import { durationLabel, planDescription } from "../lib/cardio";
import { describeSet } from "../lib/recordDisplay";
import { matchTemplateItems } from "../lib/workoutPlan";
import type { Checkin, WorkoutDraft, WorkoutTemplate, SaveTemplate, CustomExercise } from "../types";

type Props = {
  storageScope: string;
  overview: import("../types").ProgressOverview | null;
  templates: WorkoutTemplate[];
  history: Checkin[];
  workout: WorkoutDraft;
  onApply: (template: WorkoutTemplate) => boolean;
  onSave: SaveTemplate;
  customs: CustomExercise[];
  initialCategory?: string;
  initialCustom?: boolean;
  initialWeek?: boolean;
  loading: boolean;
  failed: boolean;
  stale: boolean;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
};

function templateCount(template: WorkoutTemplate, compact = false) {
  const sets = template.items.reduce((sum, item) => sum + item.sets, 0);
  if (!template.builtIn && template.items.every(item => item.tracking === "time")) return `${sets} 段`;
  return compact ? `${sets} 組` : `${template.items.length} 項 · ${sets} 組`;
}

export function TrainingLibraryDialog({ storageScope, templates, history, overview, workout, onApply, onDelete, onClose, onSave, customs, initialCategory, initialCustom, initialWeek, loading, failed, stale }: Props) {
  const [preferences, setPreferences] = useState(() => loadProgramPreferences(storageScope));
  const [editing, setEditing] = useState<{ original: WorkoutTemplate; copy: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState("");
  useDialogBack(onClose);
  const [error, setError] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const updatePreferences = (next: typeof preferences) => {
    try { storeProgramPreferences(storageScope, next); setPreferences(next); }
    catch { setError("瀏覽器空間不足，偏好設定未保存。"); }
  };
  const [tab, setTab] = useState<"templates" | "week" | "progress">(initialWeek ? "week" : "templates");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [collection, setCollection] = useState<"main" | "warmup" | "cooldown" | "custom">(initialCustom ? "custom" : "main");
  const [category, setCategory] = useState(initialCategory ?? "全部");
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const visibleTemplates = templates.filter(template => {
    if (onlyFavorites && !preferences.favorites.includes(template.id)) return false;
    if (collection === "custom") return !template.builtIn;
    return template.builtIn && (template.kind ?? "main") === collection
      && (collection !== "main" || category === "全部" || template.category === category);
  });
  const preview = visibleTemplates.find(template => template.id === previewId);
  const matches = preview ? matchTemplateItems(workout, preview) : [];
  const adding = matches.filter(match => !match.existing).length;
  const tooMany = adding + workout.items.length > 20;
  const alreadyAdded = adding === 0;
  const recent = preferences.recent.flatMap(id => templates.filter(t => t.id === id));
  const reveal = (id: string) => requestAnimationFrame(() => {
    const article = document.getElementById("template-" + id);
    article?.scrollIntoView({ block: "start" });
    article?.querySelector("h3")?.focus({ preventScroll: true });
  });
  const show = (template: WorkoutTemplate) => {
    setConfirmDelete("");
    setOnlyFavorites(false); setCategory("全部"); setCollection(template.builtIn ? template.kind ?? "main" : "custom");
    setPreviewId(template.id); reveal(template.id);
  };
  const changeCollection = (value: typeof collection) => { setCollection(value); setPreviewId(null); };
  const tabs = [["templates", "課表庫"], ["week", "一週安排"], ["progress", "訓練進度"]] as const;
  const collapse = (id: string) => {
    setPreviewId(null);
    setConfirmDelete("");
    requestAnimationFrame(() => document.getElementById("template-" + id)?.querySelector<HTMLButtonElement>(".template-apply")?.focus());
  };
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockAppForModal();
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") onClose();
      trapTabKey(event, dialogRef.current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
      previousFocus?.focus({ preventScroll: true });
    };
  }, [onClose]);

  const remove = async (id: string) => {
    setBusyId(id);
    try { await onDelete(id); updatePreferences({ favorites: preferences.favorites.filter(value => value !== id), recent: preferences.recent.filter(value => value !== id), week: preferences.week.map(value => value === id ? "" : value) }); } catch { setError("刪除失敗，課表仍保留，請稍後再試。"); } finally { setBusyId(null); }
  };

  return createPortal(
    <div className="modal-backdrop training-library-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} className="training-library" role="dialog" aria-modal="true" aria-labelledby="training-library-title">
        <header>
          <h2 id="training-library-title" className="sr-only">課表與進度</h2>
          <div className="training-library__tabs" role="tablist" aria-label="課表與進度">
            {tabs.map(([id, label], i) => <button id={"library-tab-" + id} key={id} role="tab"
              aria-selected={tab === id} aria-controls="library-page" tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)} onKeyDown={event => {
                const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
                  event.key === "ArrowRight" ? (i + 1) % tabs.length : event.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length : -1;
                if (next < 0) return;
                event.preventDefault();
                setTab(tabs[next][0]);
                event.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
              }}>{label}</button>)}
          </div>
          <button ref={closeRef} className="icon-button" onClick={onClose} aria-label="關閉課表與進度"><X /></button>
        </header>
        <div className="training-library__body" role="tabpanel" id="library-page" key={tab} aria-labelledby={"library-tab-" + tab}>
          {error && <p role="alert">{error}</p>}
          {tab === "week" ? <section className="weekly-plan">
            <h3>這週想怎麼練？</h3>
            <p>選好課表後，首頁會顯示當天的安排。休息日可留白，設定只保存在這台裝置。</p>
            <div>{["週一", "週二", "週三", "週四", "週五", "週六", "週日"].map((day, index) => <label key={day}>{day}<select aria-label={`${day}課表`} value={preferences.week[index]} onChange={event => updatePreferences({ ...preferences, week: preferences.week.map((id, i) => i === index ? event.target.value : id) })}><option value="">休息／自行活動</option>{templates.filter(item => (item.kind ?? "main") === "main").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>)}</div>
            <details><summary>怎麼安排訓練？</summary><p>以下只安排課表，不會自動打卡或加入今日訓練。肌力練習可先安排每週兩天，中間保留恢復日；舒緩依舒適度選擇，不取代一般日常活動。</p><p>居家起步：每週兩個不連續的日子做「日常活力」，其餘日依體力室內走動，墊上活動可選做。短時間伸展不能代替日常有氧活動。</p><p>健身房兩天：全身 A／B；三天：本週 A／B／A、下週 B／A／B，中間留恢復日；四天：上肢 A、下肢 A、休息、上肢 B、下肢 B。這些是擇一的安排，不是全部相加。</p><p>核心課表與全身課表同日，先移除原核心段落，再加入想練的核心課表；不會自動替換。可在今日課表點「替換動作」，換器材請重新確認重量。</p><p><a href="https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/" target="_blank" rel="noreferrer">一般活動建議：NHS</a> · <a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noreferrer">肌力安排參考：ACSM</a> · 此安排僅保存在本機</p></details>
          </section> : tab === "progress" ?
            <ProgressPanel scope={storageScope} overview={overview} history={history} loading={loading} error={failed} /> : <>
          <div className="program-sources">
            <button aria-pressed={collection !== "custom"} onClick={() => { changeCollection("main"); setCategory("全部"); setOnlyFavorites(false); }}>內建課表</button>
            <button aria-pressed={collection === "custom"} onClick={() => { changeCollection("custom"); setOnlyFavorites(false); }}>自訂課表</button>
            <button className="favorite-filter" aria-pressed={onlyFavorites} onClick={() => { setOnlyFavorites(value => !value); setPreviewId(null); }}>{onlyFavorites ? "顯示全部課表" : "只看收藏"}</button>
          </div>
          {recent.length > 0 && <details className="program-recent">
            <summary>最近使用 · {recent.length} 張</summary>
            <div className="recent-programs">{recent.map(item => <button key={item.id} onClick={() => show(item)}>{item.name}</button>)}</div>
          </details>}
          <div className="template-filters">
            {collection !== "custom" && <label>
              <select aria-label="課表類型" value={collection} onChange={event => changeCollection(event.target.value as typeof collection)}>
                <option value="main">主課表</option><option value="warmup">運動前熱身</option><option value="cooldown">運動後收尾</option><option value="custom">自訂課表</option>
              </select><ChevronDown size={15} />
            </label>}
            {collection === "main" && <label>
              <select aria-label="使用情境" value={category} onChange={event => { setCategory(event.target.value); setPreviewId(null); }}>
                {["全部", "居家肌力", "核心活動", "舒緩伸展", "健身房"].map(value => <option key={value} value={value}>{value === "全部" ? "全部情境" : value}</option>)}
              </select><ChevronDown size={15} />
            </label>}
            <span className="template-result-count" role="status">{visibleTemplates.length} 張課表</span>
          </div>
          <div className="template-grid">
            {visibleTemplates.length === 0 ? <p className="template-library-note">{loading ? "正在載入課表…" : failed && collection === "custom" ? "自訂課表暫時無法載入。" : onlyFavorites ? "這個分類尚未收藏課表，點星號即可收藏。" : "可在今日課表或 AI 預覽中儲存自訂課表。"}</p> : null}
            {visibleTemplates.map((template) => <article id={`template-${template.id}`} className={`template-card${previewId === template.id ? " template-card--preview" : ""}`} key={template.id}>
              <div><span>{template.builtIn ? template.category ?? "YOU LIAN 建議" : "自訂課表"}</span><h3 tabIndex={-1}>{template.name}</h3><p>{template.description ?? planDescription(template.items)}</p>{template.durationLabel ? <p className="template-duration">{template.durationLabel}</p> : null}</div>
              <div className="template-tools">
                <button aria-label={`${preferences.favorites.includes(template.id) ? "取消收藏" : "收藏"}${template.name}`} aria-pressed={preferences.favorites.includes(template.id)} onClick={() => updatePreferences({ ...preferences, favorites: preferences.favorites.includes(template.id) ? preferences.favorites.filter(id => id !== template.id) : [...preferences.favorites, template.id] })}><Star size={18} fill={preferences.favorites.includes(template.id) ? "currentColor" : "none"} /></button>
                {previewId === template.id && <>
                  <button onClick={() => setEditing({ original: template, copy: true })}><Copy size={16} />複製</button>
                  {!template.builtIn && <>
                    <button onClick={() => setEditing({ original: template, copy: false })}><PencilLine size={16} />編輯</button>
                    <button className="template-delete" disabled={busyId !== null} onClick={() => setConfirmDelete(template.id)} aria-label={`刪除 ${template.name}`}><Trash2 size={16} /></button>
                  </>}
                </>}
              </div>
              {previewId === template.id && confirmDelete === template.id && <div className="delete-confirm">
                <p>要刪除「{template.name}」？今天的訓練和歷史紀錄會保留。</p>
                <button disabled={!!busyId} onClick={() => setConfirmDelete("")}>取消</button>
                <button disabled={!!busyId} onClick={() => void remove(template.id)}>確認刪除</button>
              </div>}
              {previewId === template.id ? <>
                {template.equipmentNote ? <p className="template-equipment">準備：{template.equipmentNote}</p> : null}
                <ol className="template-preview-list">{template.items.map((item, index) => <li key={`${item.exerciseId}-${index}`}><div><strong>{index + 1}. {item.exerciseName}</strong>{item.note ? <p>{item.note}</p> : null}</div><span>{item.entries ? item.entries.map((set, i) => <span className="template-dose" key={i}>{item.entries!.length > 1 && `${i + 1}. `}{describeSet(set, item.exerciseId, item.note, item.exerciseName)}</span>) : `${item.sets} 組 × ${item.tracking === "time" ? `${item.durationSeconds ?? 30} 秒` : `${item.reps ?? 10} 次`}`}<small className="template-rest">休息 {item.restSeconds} 秒{item.restSeconds ? " · 可延長" : " · 直接換段"}</small></span></li>)}</ol>
                {collection !== "custom" && <details className="program-safety"><summary>如何看份量和時間？</summary>
                  <p className="template-library-note">預估時間包含休息與轉換，份量以課表為準。僅供一般練習參考，請從少量開始，不舒服就停止。</p>
                </details>}
                {template.guidance ? <ul className="template-guidance">{template.guidance.map(note => <li key={note}>{note}</li>)}</ul> : null}
                <p className="template-library-note">{template.builtIn ? "熱身排在主訓練前，收尾排在最後。" : "依自訂順序加入。"}已加入的項目維持原設定與完成狀態。</p>
                {template.companionIds ? <div className="template-companions"><span>可搭配</span>{template.companionIds.map(id => {
                  const companion = templates.find(entry => entry.id === id);
                  return companion ? <button key={id} onClick={() => show(companion)}>查看{companion.name}</button> : null;
                })}</div> : null}
              </> : null}
              <footer>
                {previewId === template.id ? <>
                  <div className="apply-summary"><strong>{template.name} · {templateCount(template, true)}</strong>
                  <small className="apply-count">{stale ? "請先處理跨日訓練" : tooMany ? "加入後超過 20 項，請先精簡課表" : `新增 ${adding} · 略過 ${matches.length - adding} · 保留已完成組`}</small></div>
                  <button className="template-collapse" aria-expanded="true" onClick={() => collapse(template.id)}>收起課表</button>
                  <button className="template-apply" disabled={alreadyAdded || tooMany || stale || loading} onClick={() => {
                    if (onApply(template)) updatePreferences({ ...preferences, recent: [template.id, ...preferences.recent.filter(id => id !== template.id)].slice(0, 4) });
                  }}>{alreadyAdded ? "動作皆已加入" : "加入今日課表"}<ChevronRight size={17} /></button>
                </> : <>
                  <small>{templateCount(template)}</small>
                  <button className="template-apply" aria-expanded="false" onClick={() => { setConfirmDelete(""); setPreviewId(template.id); reveal(template.id); }}>查看課表<ChevronDown size={17} /></button>
                </>}
              </footer>
            </article>)}
          </div>
          </>}
        </div>
        {editing && <TemplateEditor {...editing} customs={customs} onSave={onSave} onClose={() => setEditing(null)} onSaved={saved => {
          setEditing(null); setConfirmDelete(""); show(saved);
        }} />}
      </div>
    </div>,
    document.body,
  );
}
