import { useState } from "react";

type Props = { initialName?: string; onSave: (name: string) => Promise<void> };

export function SaveWorkoutTemplate({ onSave, initialName = "" }: Props) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);

  const save = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onSave(name.trim());
      setName("");
      setFeedback({ error: false, message: "已儲存每組設定，可在「課表與進度 → 自訂課表」找到。" });
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : "儲存失敗，請稍後重試。" });
    } finally {
      setBusy(false);
    }
  };

  return <details className="template-save-disclosure">
    <summary>將今日課表儲存為自訂課表</summary>
    <div className="template-save-panel">
      <label>課表名稱<input aria-label="自訂課表名稱" maxLength={40} value={name} disabled={busy}
        onChange={event => { setName(event.target.value); setFeedback(null); }} placeholder="例如：週一推力日" /></label>
      <button disabled={!name.trim() || busy} onClick={() => void save()}>{busy ? "儲存中" : "儲存課表"}</button>
    </div>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "sheet-warning" : undefined}>{feedback.message}</p>}
  </details>;
}
