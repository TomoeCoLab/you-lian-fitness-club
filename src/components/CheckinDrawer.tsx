import { ClubMark } from "./Brand";
import { volumeSummary } from "../lib/trainingStats";
import { treadmillSummary } from "../lib/cardio";
import { useDialogBack } from "../lib/useDialogBack";
import { phaseLabels } from "../lib/workoutPlan";
import { describeSet, describeExercise } from "../lib/recordDisplay";
import { Camera, Check, ChevronRight, ImageIcon, Plus, X, UsersRound, TabletSmartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CheckinDraft, CheckinMode, Exercise } from "../types";
import { formatSelectedDate, todayKey } from "../lib/date";
import { optimizeCheckinPhoto } from "../lib/image";
import { lockAppForModal, trapTabKey } from "../lib/modal";

type CheckinDrawerProps = {
  storageScope: string;
  photoDrafts: Map<string, File>;
  date: string;
  prefill?: CheckinDraft | null;
  onClose: () => void;
  onSave: (draft: CheckinDraft, photo: File | null) => Promise<void>;
  localOnly?: boolean;
  onDetailedRequested?: () => void;
};

const options: Array<{ mode: CheckinMode; index: number; title: string; description: string }> = [
  { mode: "quick", index: 1, title: "快速打卡", description: "一鍵留下今天有練" },
  { mode: "standard", index: 2, title: "一般紀錄", description: "類型、時長、心得與照片" },
  { mode: "detailed", index: 3, title: "前往逐組訓練", description: "完成後帶回打卡" },
];

const emptyExercise: Exercise = { name: "", sets: 3, weight: 0, reps: 10 };

const DRAFT_KEY = "you-lian:checkin-draft:v1";

function readDraft(date: string, prefill: CheckinDraft | null | undefined, storageScope: string): CheckinDraft {
  if (prefill) return prefill;
  try {
    const parsed = JSON.parse(localStorage.getItem(`${DRAFT_KEY}:${storageScope}`) ?? "null") as CheckinDraft | null;
    if (parsed?.date === date && ["quick", "standard"].includes(parsed.mode) && Array.isArray(parsed.exercises)) return parsed;
  } catch {
    // A malformed local draft should never block check-in.
  }
  return { date, mode: "quick", workoutType: null, durationMinutes: null, note: null, exercises: [{ ...emptyExercise }] };
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function CheckinDrawer({ date, prefill, onClose, onSave, localOnly = false, onDetailedRequested, storageScope, photoDrafts }: CheckinDrawerProps) {
  const [initial] = useState(() => readDraft(date, prefill, storageScope));
  const [submissionId] = useState(() => initial.submissionId ?? crypto.randomUUID());
  const draftKey = `${DRAFT_KEY}:${storageScope}${prefill ? ":workout" : ""}`;
  const [mode, setMode] = useState<CheckinMode>(initial.mode);
  const [workoutType, setWorkoutType] = useState(initial.workoutType ?? "");
  const [duration, setDuration] = useState(initial.durationMinutes?.toString() ?? "");
  const [note, setNote] = useState(initial.note ?? "");
  const [exercises] = useState<Exercise[]>(initial.exercises.length ? initial.exercises : [{ ...emptyExercise }]);
  const volume = volumeSummary(exercises);
  const estimate = treadmillSummary(exercises);
  const allEntries = exercises.flatMap(exercise => exercise.entries ?? []);
  const timedMinutes = prefill && allEntries.length && allEntries.every(e => e.completed && e.durationSeconds != null)
    ? Math.round(allEntries.reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0) / 60) : 0;
  const [photo, setPhoto] = useState<File | null>(() => photoDrafts.get(submissionId) ?? null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [optimizingPhoto, setOptimizingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [photoMissing, setPhotoMissing] = useState(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null");
      return !photo && draft?.submissionId === submissionId && !!draft.hadPhoto;
    } catch { return false; }
  });
  const [discard, setDiscard] = useState(false);
  onCloseRef.current = () => { if (!saving && !optimizingPhoto) onClose(); };
  useDialogBack(() => onCloseRef.current());

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockAppForModal();
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
      trapTabKey(event, dialogRef.current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
      previousFocusRef.current?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const durationMinutes = duration === "" ? null : Number(duration);
    try { localStorage.setItem(draftKey, JSON.stringify({ hadPhoto: !!photo || photoMissing, submissionId, date, mode, workoutType: workoutType.trim() || null, durationMinutes, note: note.trim() || null, exercises } satisfies CheckinDraft & { hadPhoto: boolean })); }
    catch { setError("無法暫存打卡草稿，請勿關閉頁面；照片不會跨頁保存。"); }
  }, [date, duration, exercises, mode, note, prefill, workoutType, photo, photoMissing, draftKey, submissionId]);

  useEffect(() => {
    if (!photo) {
      photoDrafts.delete(submissionId);
      setPhotoPreview(null);
      return;
    }
    photoDrafts.set(submissionId, photo);
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo, photoDrafts, submissionId]);

  const choosePhoto = async (file: File | null) => {
    if (!file) return;
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type)) {
      setError("照片必須是 JPEG、PNG 或 WebP。");
      return;
    }
    setOptimizingPhoto(true);
    setError(null);
    try { setPhoto(await optimizeCheckinPhoto(file)); setPhotoMissing(false); }
    catch { setError("照片處理失敗，請重新選擇 JPEG、PNG 或 WebP 照片。"); }
    finally { setOptimizingPhoto(false); }
  };

  const submit = async () => {
    if (saving || optimizingPhoto || (mode !== "quick" && photoMissing)) return;
    const durationValue = duration === "" ? null : Number(duration);
    if (mode !== "quick" && durationValue !== null && (!Number.isInteger(durationValue) || !inRange(durationValue, 1, 1440))) {
      setError("訓練時長請填 1～1440 分鐘。");
      return;
    }
    if (photo && photo.size > 5_000_000) {
      setError("照片壓縮後仍超過 5 MB，請改選另一張照片。");
      return;
    }
    const cleanExercises = mode === "detailed" ? exercises.filter((exercise) => exercise.name.trim()) : [];
    if (mode === "detailed" && cleanExercises.length === 0) {
      setError("完整訓練至少需要一個動作名稱。");
      return;
    }
    if (cleanExercises.some((exercise) => !inRange(exercise.sets, 1, 100) || (exercise.weight !== null && !inRange(exercise.weight, 0, 1000)) || !inRange(exercise.reps, 1, 1000))) {
      setError("請檢查組數、重量與次數；欄位不能留空或超出範圍。");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({ submissionId, date, mode, workoutType: mode === "quick" ? null : workoutType.trim() || null, durationMinutes: mode === "quick" ? null : durationValue, note: mode === "quick" ? null : note.trim() || null, exercises: cleanExercises }, mode === "quick" ? null : photo);
      photoDrafts.delete(submissionId);
      localStorage.removeItem(draftKey);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "儲存失敗，請稍後再試。";
      setError(message === "Invalid check-in" ? "資料格式不正確，請檢查時長與訓練欄位。" : message);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="drawer-layer" role="presentation">
      <button className="drawer-scrim" disabled={saving || optimizingPhoto} onClick={onClose} aria-label="關閉打卡視窗" />
      <section ref={dialogRef} className="checkin-drawer" role="dialog" aria-modal="true" aria-labelledby="checkin-title" tabIndex={-1}>
        <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <header className="drawer-header">
            <div><h2 id="checkin-title">{date === todayKey() ? "今天練了什麼？" : "補記 " + date + " 的訓練"}</h2><p>{formatSelectedDate(date)}</p></div>
            <button ref={closeRef} type="button" disabled={saving || optimizingPhoto} className="icon-button icon-button--plain" onClick={onClose} aria-label="關閉"><X size={28} /></button>
          </header>

          <div className="drawer-body">
          {prefill ? <p className="checkout-preserve-note">這次會保存已完成的逐組紀錄；尚未完成的動作與組數會保留在今日課表。</p> : <div className="mode-list" role="radiogroup" aria-label="打卡深度">
            {options.map((option) => (
              <button type="button" className={`mode-row${mode === option.mode ? " mode-row--selected" : ""}`} key={option.mode} onClick={() => {
                if (option.mode === "detailed" && !prefill && onDetailedRequested) {
                  onDetailedRequested();
                  return;
                }
                setMode(option.mode);
              }} role={option.mode === "detailed" ? "button" : "radio"} aria-checked={option.mode === "detailed" ? undefined : mode === option.mode}>
                <span className="mode-row__index">{option.index}</span><strong>{option.title}</strong><span>{option.description}</span>{mode === option.mode ? <Check size={20} strokeWidth={2.6} /> : <ChevronRight size={20} />}
              </button>
            ))}
          </div>}

          {mode === "quick" ? (
            <div className="quick-state"><span className="quick-state__mark"><ClubMark /></span><div><strong>只想記下今天有練？</strong><p>按「完成打卡」就會在日曆上圈起今天。</p></div></div>
          ) : (
            <div className="drawer-form">
              <div className="form-grid">
                <label className="field"><span>{mode === "detailed" ? "訓練名稱" : "訓練類型"}</span><input value={workoutType} onChange={(event) => setWorkoutType(event.target.value)} placeholder={mode === "detailed" ? "例如：下肢訓練" : "例如：重訓、跑步"} maxLength={40} /></label>
                <label className="field field--duration"><span>訓練時長</span><span className="duration-input"><input type="number" inputMode="numeric" min="1" max="1440" value={duration} onChange={(event) => setDuration(event.target.value)} placeholder="60" /><em>分鐘</em></span></label>
              </div>

              {timedMinutes > 0 && timedMinutes <= 1440 && timedMinutes !== Number(duration) &&
                <div className="duration-suggestion">
                  <span>已完成的計時組合計 {timedMinutes} 分鐘。請核對實際訓練時長。</span>
                  <button type="button" onClick={() => setDuration(String(timedMinutes))}>帶入 {timedMinutes} 分鐘</button>
                </div>}

              {mode === "detailed" ? (
                <div className="exercise-editor">
                  {volume && <div className="volume-strip">{volume}</div>}
                  {estimate && <p className="interval-estimate">{estimate}</p>}
                  {exercises.map((exercise, index) => (
                    <fieldset className="exercise-entry-card" key={`exercise-${index}`}>
                      <legend>動作 {index + 1} / {exercises.length}</legend>
                      <label className="exercise-entry-card__name"><span>動作名稱</span><input value={exercise.name} readOnly /></label>
                      <label><span>完成組數</span><input value={exercise.sets} readOnly /></label>
                      {(exercise.phase || exercise.note) && <p className="checkout-context">
                        {[exercise.phase && phaseLabels[exercise.phase], exercise.note].filter(Boolean).join(" · ")}
                      </p>}
                      <div className="exercise-row__entries">
                        <strong>{describeExercise(exercise)}</strong>
                        {exercise.entries?.map((entry, i) => <span key={entry.id}>第 {i + 1} 組　{describeSet(entry, exercise.exerciseId, exercise.note, exercise.name)}</span>)}
                      </div>
                      {exercise.sessionNote ? <p className="exercise-entry-card__note">本次備註：{exercise.sessionNote}</p> : null}
                    </fieldset>
                  ))}
                  {!prefill ? <button type="button" className="add-exercise" onClick={onDetailedRequested}><Plus size={18} />前往訓練模式新增動作</button> : null}
                </div>
              ) : null}

              <label className="field"><span>心得（選填）</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="今天的狀態如何？" maxLength={200} rows={3} /><small>{note.length} / 200</small></label>

              {photoMissing && <p className="form-error" role="alert">照片未跨頁保存，請重新選取或<button type="button" onClick={() => setPhotoMissing(false)}>略過照片</button></p>}
              <div className="photo-field">
                {photoPreview ? <div className="photo-preview"><img src={photoPreview} alt="準備上傳的訓練照片預覽" /><button type="button" onClick={() => setPhoto(null)} aria-label="移除照片"><X size={18} /></button></div> : null}
                <label className="photo-input"><Camera size={20} /><span>{optimizingPhoto ? "正在壓縮照片…" : photo ? `${photo.name} · ${Math.ceil(photo.size / 1024)} KB` : "拍照或選擇訓練照片（選填）"}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={optimizingPhoto} onChange={(event) => void choosePhoto(event.target.files?.[0] ?? null)} /></label>
                {!photoPreview ? <span className="photo-field__hint"><ImageIcon size={15} />照片會自動縮圖。重新整理頁面後需要重選。</span> : null}
              </div>
            </div>
          )}

          {(photo || note || workoutType || duration) && <div className="checkin-draft-actions">
            {discard ? <><span>捨棄文字和照片？逐組紀錄會保留。</span>
              <button type="button" disabled={saving || optimizingPhoto} onClick={() => { photoDrafts.delete(submissionId); localStorage.removeItem(draftKey); onClose(); }}>確認捨棄</button>
              <button type="button" onClick={() => setDiscard(false)}>返回</button></>
              : <button type="button" disabled={saving || optimizingPhoto} onClick={() => setDiscard(true)}>捨棄打卡草稿</button>}
          </div>}
          </div>
          <footer className="drawer-actions">
            <div className="visibility-row">{localOnly ? <TabletSmartphone size={18} /> : <UsersRound size={18} />}<span>{localOnly ? "只保存在這個瀏覽器" : "只顯示給「今天有練」伺服器成員"}</span></div>
            {mode === "quick" && !!(workoutType || duration || note || photo || photoMissing) && <p className="quick-draft-warning">快速打卡只記錄日期，先前填寫的內容與照片不會送出。切回一般紀錄即可保留。</p>}
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button type="button" disabled={saving || optimizingPhoto} className="secondary-button" onClick={onClose}>{mode === "quick" ? "取消" : "保留草稿"}</button>
            <button type="submit" className="primary-button" disabled={saving || optimizingPhoto || (mode !== "quick" && photoMissing)}>{saving ? "儲存中…" : "完成打卡"}</button>
          </footer>
        </form>
      </section>
    </div>,
    document.body,
  );
}
