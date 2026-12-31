import { MonthHeading, useMonthTurn, type MonthPaging } from "./MonthHeading";
import { useMemo } from "react";
import type { Checkin } from "../types";
import { calendarDays, dateFromKey, formatMonth, monthKey, todayKey } from "../lib/date";
import { Avatar } from "./Avatar";

type CalendarProps = MonthPaging & {
  userId: string;
  checkins: Checkin[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
};

const weekdays = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

export function Calendar({
  month,
  userId,
  checkins,
  selectedDate,
  onSelectDate,
  onPreviousMonth,
  onNextMonth,
  onToday,
}: CalendarProps) {
  const byDate = useMemo(() => {
    const map = new Map<string, Map<string, Checkin[]>>();
    for (const checkin of checkins) {
      const day = map.get(checkin.date) ?? new Map<string, Checkin[]>();
      const sessions = day.get(checkin.user.id) ?? [];
      sessions.push(checkin);
      day.set(checkin.user.id, sessions);
      map.set(checkin.date, day);
    }
    return map;
  }, [checkins]);

  const today = todayKey();
  const page = useMonthTurn(month);
  const trainingDays = [...byDate.entries()].filter(([key, day]) => key.startsWith(monthKey(month)) && day.has(userId)).length;
  return (
    <section className="calendar" aria-label={formatMonth(month)}>
      <MonthHeading {...{ month, onPreviousMonth, onNextMonth, onToday }} />
      <div className="calendar__weekdays" aria-hidden="true">
        {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
      </div>
      <div className="calendar__grid" ref={page}>
        {calendarDays(month).map((day) => {
          const dayUsers = [...(byDate.get(day.key)?.values() ?? [])];
          const sessionCount = dayUsers.reduce((total, sessions) => total + sessions.length, 0);
          const selected = day.key === selectedDate;
          const dayLabel = `${formatMonth(dateFromKey(day.key))} ${day.dayNumber} 日`;
          const trained = byDate.get(day.key)?.has(userId);
          return (
            <button
              className={`calendar-day${selected ? " calendar-day--selected" : ""}${day.inMonth ? "" : " calendar-day--muted"}`}
              key={day.key}
              onClick={() => onSelectDate(day.key)}
              aria-label={`${dayLabel}，${dayUsers.length} 人、${sessionCount} 場訓練${trained ? "，你有練" : ""}`}
              aria-current={day.key === today ? "date" : undefined}
              aria-pressed={selected}
            >
              <span className="calendar-day__number">
                {day.dayNumber}
                {trained && <svg className="day-stamp" viewBox="0 0 44 40" aria-hidden="true" fill="none">
                  <path pathLength="1" d="M31 4C18 1 1 13 3 26s30 14 37-5C44 9 33 1 22 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                </svg>}
              </span>
              {dayUsers.length > 0 ? (
                <span className="calendar-day__avatars" aria-hidden="true">
                  {dayUsers.slice(0, 3).map((sessions) => (
                    <span className="calendar-day__person" key={sessions[0].user.id}>
                      <Avatar user={sessions[0].user} size="sm" />
                      {sessions.length > 1 ? <span className="calendar-day__count">×{sessions.length}</span> : null}
                    </span>
                  ))}
                  {dayUsers.length > 1 && <span className="calendar-day__others">+{dayUsers.length - 1}</span>}
                  {dayUsers.length > 3 ? <span className="calendar-day__more">+{dayUsers.length - 3}</span> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="calendar-foot">
        <span>{trainingDays ? <>這個月練了 <b>{trainingDays}</b> 天</> : "圈起來的日期是你的訓練日"}</span>
        <span>點日期看紀錄</span>
      </p>
    </section>
  );
}
