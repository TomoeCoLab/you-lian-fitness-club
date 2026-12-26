import { ArrowRight, CalendarClock, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockAppForModal, trapTabKey } from "../lib/modal";
import { useDialogBack } from "../lib/useDialogBack";

type StaleWorkoutDialogProps = {
  date: string;
  completedSets: number;
  remaining: number;
  unit: "組" | "段";
  onFinishPrevious: () => void;
  onStartToday: () => void;
  onContinue: () => void;
  onClose: () => void;
};

export function StaleWorkoutDialog({ date, completedSets, remaining, unit, onFinishPrevious, onStartToday, onContinue, onClose }: StaleWorkoutDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [discard, setDiscard] = useState(false);
  useDialogBack(onClose);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockAppForModal();
    closeRef.current?.focus();
    return () => { unlock(); previousFocus?.focus({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="stale-workout-layer">
      <button className="stale-workout-scrim" onClick={onClose} aria-label="稍後處理前次訓練" />
      <div ref={dialogRef} className="stale-workout-dialog" role="dialog" aria-modal="true" aria-labelledby="stale-workout-title" tabIndex={-1}
        onKeyDown={event => { if (event.key === "Escape") onClose(); trapTabKey(event.nativeEvent, dialogRef.current); }}>
        <header>
          <CalendarClock size={26} />
          <div><span>跨日訓練</span><h2 id="stale-workout-title">前次訓練還沒收尾</h2></div>
          <button ref={closeRef} className="icon-button" onClick={onClose} aria-label="關閉"><X size={22} /></button>
        </header>
        <p>{date} · {completedSets ? `已完成 ${completedSets} ${unit}。先補記當天的訓練，再決定是否把剩餘內容帶到今天。` : `還有 ${remaining} ${unit}沒做。帶到今天後會重新計時，已儲存的紀錄不會改變。`}</p>
        <div className="stale-workout-actions">
          {discard ? <>
            <p role="alert">確定清空前次未送出的所有內容？這個動作無法復原。</p>
            <button className="stale-workout-primary" onClick={() => setDiscard(false)}>保留課表</button>
            <button className="stale-workout-secondary" onClick={onStartToday}>確認清空並開始今天</button>
          </> : <>
            {completedSets ? <button className="stale-workout-primary" onClick={onFinishPrevious}>
              <span><strong>完成前次打卡</strong><small>記在 {date}，時長計算到最後一次紀錄</small></span><ArrowRight size={20} />
            </button> : <button className="stale-workout-primary" onClick={onContinue}>
              <span><strong>把剩下 {remaining} {unit}帶到今天</strong><small>保留動作順序、份量與課表設定</small></span><ArrowRight size={20} />
            </button>}
            <button className="stale-workout-secondary" onClick={onClose}>稍後決定</button>
            <button className="stale-workout-secondary" onClick={() => setDiscard(true)}><Trash2 size={18} />清空並開始今天</button>
          </>}
        </div>
      </div>
    </div>, document.body,
  );
}
