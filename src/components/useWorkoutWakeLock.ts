import { useEffect, useState } from "react";

export function useWorkoutWakeLock(wanted: boolean) {
  const [status, setStatus] = useState<"idle" | "active" | "blocked">("idle");
  useEffect(() => {
    if (!wanted || !navigator.wakeLock) { setStatus("idle"); return; }
    let disposed = false, pending = false;
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      if (disposed || pending || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      pending = true;
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (disposed || document.visibilityState !== "visible") {
          await sentinel.release();
          return;
        }
        lock = sentinel;
        setStatus("active");
        sentinel.addEventListener("release", () => {
          if (!disposed && sentinel === lock) setStatus(document.hidden ? "idle" : "blocked");
        });
      } catch {
        if (!disposed) setStatus("blocked");
      } finally { pending = false; }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, [wanted]);
  return navigator.wakeLock ? status : "unsupported";
}

export function useTrainingOption(scope: string, option: string, fallback: boolean) {
  const key = "you-lian:timer-option:" + scope + ":" + option;
  const [enabled, set] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored == null ? fallback : stored === "on";
    } catch { return fallback; }
  });
  return [enabled, (value: boolean) => {
    set(value);
    try { localStorage.setItem(key, value ? "on" : "off"); } catch { /* Still usable for this run. */ }
  }] as const;
}
