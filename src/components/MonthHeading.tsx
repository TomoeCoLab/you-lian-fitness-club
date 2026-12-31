import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { formatMonth } from "../lib/date";

export type MonthPaging = {
  month: Date;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
};

export function MonthHeading({ month, onPreviousMonth, onNextMonth, onToday, feed = false }: MonthPaging & { feed?: boolean }) {
  return (
    <div className={feed ? "month-heading friend-feed__month" : "month-heading calendar__header"}>
      <h2 aria-label={formatMonth(month)} aria-live="polite" aria-atomic="true">
        <span key={formatMonth(month)}>{String(month.getMonth() + 1).padStart(2, "0")}</span>
        <span className="month-heading__year">{month.getFullYear()}<span lang="en">{month.toLocaleDateString("en", { month: "long" })}</span></span>
      </h2>
      <div className="calendar__controls">
        <button className="icon-button" onClick={onPreviousMonth} aria-label="上個月"><ChevronLeft size={20} /></button>
        <button onClick={onToday}>{feed ? "本月" : "今天"}</button>
        <button className="icon-button" onClick={onNextMonth} aria-label="下個月"><ChevronRight size={20} /></button>
      </div>
    </div>
  );
}

/** Keep the focused date button mounted while turning a page. */
export function useMonthTurn(month: Date) {
  const page = useRef<HTMLDivElement>(null);
  const current = month.getFullYear() * 12 + month.getMonth();
  const previous = useRef(current);
  useLayoutEffect(() => {
    const direction = Math.sign(current - previous.current);
    previous.current = current;
    if (!direction || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const turn = page.current?.animate?.([
      { translate: `${10 * direction}px 0`, opacity: .4 },
      { translate: "0 0", opacity: 1 },
    ], { duration: 275, easing: "cubic-bezier(.23,.72,.24,1)" });
    return () => turn?.cancel();
  }, [current]);
  return page;
}
