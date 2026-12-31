import { useDialogBack } from "../lib/useDialogBack";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Native top-layer dialog keeps nested instruction sheets and focus isolated. */
export function TrainingSheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  useDialogBack(onClose);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pointer = useRef<{ id: number; start: number } | null>(null);
  const finish = (cancel: boolean, end: number) => {
    const touch = pointer.current;
    if (!touch || !ref.current) return;
    pointer.current = null;
    ref.current.classList.remove("is-pulling");
    ref.current.style.removeProperty("--pull");
    if (!cancel && end - touch.start > 84) close.current();
  };
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    dialog?.scrollTo({ top: 0 });
    document.body.classList.add("sheet-open");
    return () => {
      dialog?.close();
      if (!document.querySelector("dialog[open]")) document.body.classList.remove("sheet-open");
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={`training-sheet ${className}`} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close.current(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close.current(); }}>
    <div className="training-sheet__surface">
      <header className="training-sheet__header"
        onPointerDown={event => {
          if (event.pointerType !== "touch" || !event.isPrimary || (event.target as Element).closest("button")
              || !window.matchMedia("(max-width: 760px)").matches) return;
          pointer.current = { id: event.pointerId, start: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
          ref.current?.classList.add("is-pulling");
        }}
        onPointerMove={event => {
          if (pointer.current?.id !== event.pointerId) return;
          ref.current?.style.setProperty("--pull", Math.max(0, event.clientY - pointer.current.start) + "px");
        }}
        onPointerUp={event => { if (pointer.current?.id === event.pointerId) finish(false, event.clientY); }}
        onLostPointerCapture={() => finish(true, 0)}>
        <h2 id={titleId}>{title}</h2>
        <button type="button" onClick={onClose} aria-label={`關閉${title}`}><X size={22} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}
