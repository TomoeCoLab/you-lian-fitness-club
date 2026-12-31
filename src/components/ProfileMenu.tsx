import { Camera, ChevronDown, LogOut, PenLine, Settings2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { User } from "../types";
import { Avatar } from "./Avatar";

type ProfileProps = {
  user: User;
  localOnly: boolean;
  onCheckin: () => void;
  onManage: () => void;
  onLogout: () => void;
};

export function ProfileMenu({ user, localOnly, onCheckin, onManage, onLogout }: ProfileProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const label = localOnly ? "訪客 · 本機" : user.displayName;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function move(key: string) {
    setOpen(true);
    requestAnimationFrame(() => {
      const items = Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
      if (!items.length) return;
      const i = items.findIndex(item => item === document.activeElement);
      const last = items.length - 1;
      const next = key === "Home" ? 0 : key === "End" ? last
        : key === "ArrowDown" ? (i + 1) % items.length : i <= 0 ? last : i - 1;
      items[next].focus({ preventScroll: true });
      items[next].scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div ref={root} className="profile-control"
      onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (event.key === "Escape" && open) dismiss();
        else if (["ArrowDown", "ArrowUp"].includes(event.key) || (open && ["Home", "End"].includes(event.key))) {
          event.preventDefault();
          move(event.key);
        }
      }}>
      <button ref={trigger} className="profile-trigger" aria-label={label + "，帳號選單"}
        aria-controls={open ? menuId : undefined} aria-expanded={open} aria-haspopup="menu"
        onClick={() => open ? dismiss() : move("Home")}>
        <Avatar user={user} /><span>{label}</span><ChevronDown size={16} />
      </button>
      {open && <div className="profile-menu" id={menuId} role="menu" aria-label="帳號選單">
        <div role="presentation"><Avatar user={user} />
          <span><strong>{localOnly ? "訪客模式" : user.displayName}</strong>
            <small>{localOnly ? "資料只在此瀏覽器" : "Discord 伺服器成員"}</small></span>
        </div>
        <button role="menuitem" tabIndex={-1} onClick={() => { dismiss(); onManage(); }}>
          <Settings2 size={18} />{localOnly ? "資料備份與通知" : "同步與通知"}
        </button>
        <button role="menuitem" tabIndex={-1} onClick={() => { dismiss(); onCheckin(); }}>
          <PenLine size={18} />今天有練
        </button>
        <a role="menuitem" tabIndex={-1} href="/credits" target="_blank" rel="noopener noreferrer" onClick={dismiss}>
          <Camera size={18} />攝影與字體授權
        </a>
        <button role="menuitem" tabIndex={-1} onClick={() => { dismiss(); onLogout(); }}>
          <LogOut size={18} />{localOnly ? "離開訪客模式" : "登出"}
        </button>
      </div>}
    </div>
  );
}
