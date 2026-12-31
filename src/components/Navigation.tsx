import { BookOpen, CalendarDays, NotebookTabs, Users } from "lucide-react";

export type View = "calendar" | "activity" | "guide";
type NavigationProps = {
  view: View;
  localOnly: boolean;
  onSelect: (next: View) => void;
  mobile?: boolean;
};

export function Navigation({ view, localOnly, onSelect, mobile }: NavigationProps) {
  const entries = [
    ["calendar", "日曆", CalendarDays],
    ["activity", localOnly ? "我的紀錄" : "好友動態", localOnly ? NotebookTabs : Users],
    ["guide", "健身指引", BookOpen],
  ] as const;

  return (
    <nav className={mobile ? "mobile-nav" : "desktop-nav"} aria-label={mobile ? "行動版導覽" : "主要導覽"} data-view={view}>
      {entries.map(([id, label, Icon]) => (
        <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => onSelect(id)}>
          {mobile && <Icon size={21} aria-hidden="true" />}<span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
