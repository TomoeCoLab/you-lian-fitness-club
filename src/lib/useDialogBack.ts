import { useEffect, useRef } from "react";

// A same-URL entry protects the view even with nested sheets. Settle unmounts
// together so switching sheets and StrictMode never pop the underlying route.
const stack: Array<() => void> = [];
let backingOut = false;
function sync() {
  if (backingOut) return;
  if (stack.length && !history.state?.youLianOverlay) {
    history.pushState({ ...history.state, youLianOverlay: true }, "");
  } else if (!stack.length && history.state?.youLianOverlay) {
    backingOut = true;
    history.back();
  }
}

function popped() {
  if (!backingOut) stack.at(-1)?.();
  backingOut = false;
  requestAnimationFrame(sync);
}

export function useDialogBack(onClose: () => void, open = true) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const entry = () => close.current();
    stack.push(entry);
    window.addEventListener("popstate", popped);
    sync();
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      queueMicrotask(sync);
    };
  }, [open]);
}
