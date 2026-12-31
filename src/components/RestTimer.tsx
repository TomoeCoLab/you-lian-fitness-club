import { ChevronUp, Pause, Play, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { TimeTrack } from "./TimeTrack";
import { clockLabel } from "../lib/cardio";
import { adjustTimer, remainingSeconds, type Countdown } from "../lib/timer";

export function useSeconds(timer: Countdown | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer || timer.pausedRemaining != null) return;
    let previous = remainingSeconds(timer);
    if (!previous) { tick(n => n + 1); return; }
    const refresh = () => {
      const current = remainingSeconds(timer);
      if (previous === current) return;
      previous = current;
      tick(n => n + 1);
      if (!current) {
        window.clearInterval(interval);
        if ("vibrate" in navigator && document.visibilityState === "visible") navigator.vibrate([160, 80, 160]);
      }
    };
    const interval = window.setInterval(refresh, 250);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [timer]);
  return timer ? remainingSeconds(timer) : 0;
}

export function RestTimer({ timer, label, onChange, onNext, nextLabel, collapsible = false }: {
  timer: Countdown; label: string; onChange: (value: Countdown | null) => void;
  onNext?: () => void; nextLabel?: string; collapsible?: boolean;
}) {
  const remaining = useSeconds(timer);
  const [expanded, setExpanded] = useState(false);
  const [extension, setExtension] = useState(() => Math.max(0, remaining - timer.seconds));
  const work = timer.kind === "work";
  const running = timer.pausedRemaining == null;
  const status = work ? remaining ? "動作進行中" : "本組時間到" : remaining ? "休息中" : "休息完成";
  return <section className="training-countdown" aria-label={label + "倒數"} data-finished={!remaining} data-collapsed={collapsible && !expanded}>
    <TimeTrack seconds={remaining} duration={timer.seconds + extension} />
    <div className="countdown-info"><strong role="timer" data-long={remaining >= 3600}>{clockLabel(remaining)}</strong>
      <div><span role="status">{running || !remaining ? status : "已暫停"}</span><small>{label}</small></div>
      {collapsible && <button className="countdown-toggle" aria-label={expanded ? "收合計時控制" : "展開計時控制"}
        aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
        <ChevronUp size={15} />
      </button>}
    </div>
    <div className="countdown-actions">
      {remaining > 0 && <button onClick={() => onChange(adjustTimer(timer, "toggle"))} aria-label={running ? "暫停計時" : "繼續計時"}>
        {running ? <Pause size={18} /> : <Play size={18} />}</button>}
      {!work && <button aria-label="這次再休 15 秒" onClick={() => { setExtension(value => value + 15); onChange(adjustTimer(timer, "extend")); }}>+15 秒</button>}
      {work && <button onClick={() => onChange(adjustTimer(timer, "reset"))} aria-label="重新計時"><RotateCcw size={18} /></button>}
      {onNext && !remaining && <button className="countdown-next" onClick={onNext}>{nextLabel}</button>}
      <button onClick={() => onChange(null)} aria-label="關閉計時器"><X size={19} /></button>
    </div>
  </section>;
}
