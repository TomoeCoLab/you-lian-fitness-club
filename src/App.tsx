import { completedExercises, workoutTitle } from "./lib/recordDisplay";
import { CalendarDays, Check, ChevronDown, CircleAlert, Dumbbell, LogOut, NotebookTabs, TabletSmartphone, Users, X, ChartNoAxesColumn } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiError, api } from "./lib/api";
import { dateFromKey, dateKey, monthKey, shiftMonth, todayKey } from "./lib/date";
import type { AppConfig, Checkin, CheckinDraft, CustomExercise, ReactionKind, User, WorkoutTemplate, WorkoutTemplateItem } from "./types";
import { ActivityRail } from "./components/ActivityRail";
import { Avatar } from "./components/Avatar";
import { Brand } from "./components/Brand";
import { Calendar } from "./components/Calendar";
import { CheckinDrawer } from "./components/CheckinDrawer";
import { FriendFeed } from "./components/FriendFeed";
import { HeroCarousel } from "./components/HeroCarousel";
import { LoginScreen } from "./components/LoginScreen";
import { isCardioSequence } from "./lib/cardio";
import { StaleWorkoutDialog } from "./components/StaleWorkoutDialog";
import { TrainingGuide, type GuidePosition } from "./components/TrainingGuide";
import { DataManagementDialog } from "./components/DataManagementDialog";
import { TodayTraining } from "./components/TodayTraining";
import { ProgressPanel } from "./components/ProgressPanel";
import { TrainingSheet } from "./components/TrainingSheet";
import { rememberProgram } from "./lib/programPreferences";
import {
  GUEST_MODE_KEY,
  guestUser,
  loadGuestHistory,
  loadGuestMonth,
  saveGuestCheckin,
  setGuestReaction,
  revokeGuestPhotoUrls,
} from "./lib/guestStore";
import { createGuestTemplate, deleteGuestTemplate, loadGuestTemplates, updateGuestTemplate } from "./lib/templateStore";
import { clearWorkout, emptyWorkout, loadWorkout, saveWorkout } from "./lib/workoutStore";
import { addTemplate, itemKey, remainingWorkout, unfinishedMovement } from "./lib/workoutPlan";
import { loadCustomExercises, saveCustomExercise } from "./lib/customExerciseStore";
import type { ProgressOverview, WorkoutDraft } from "./types";

type View = "calendar" | "activity" | "guide";
type Session = { kind: "discord" | "guest"; user: User };

function viewFromHash(): View {
  const value = window.location.hash.replace(/^#\/?/, "");
  return value === "activity" || value === "guide" ? value : "calendar";
}

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState(false);
  const [month, setMonth] = useState(() => {
    const today = dateFromKey(todayKey());
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const photoDrafts = useRef(new Map<string, File>());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<View>(() => viewFromHash());
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const notify = useCallback((message: string, error = false) => setToast({ message, error }), []);
  const [today, setToday] = useState(todayKey);
  const [launch, setLaunch] = useState<string>();
  const [progressOpen, setProgressOpen] = useState(false);
  const [calendarError, setCalendarError] = useState(false);
  const [guideError, setGuideError] = useState(false);
  const scrollPositions = useRef<Partial<Record<View, number>>>({});
  const guidePosition = useRef<GuidePosition>({ list: 0, detail: 0, collection: "all" });
  const currentView = useRef(view);
  useEffect(() => {
    if (!toast) return;
    const delay = window.setTimeout(() => setToast(null), toast.error ? 5800 : 3200);
    return () => window.clearTimeout(delay);
  }, [toast]);

  useEffect(() => {
    const refresh = () => setToday(todayKey());
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const [workout, setWorkout] = useState<WorkoutDraft>(emptyWorkout);
  const storageScope = session?.kind === "discord" ? `discord:${session.user.id}` : "guest";
  const [drawerPrefill, setDrawerPrefill] = useState<CheckinDraft | null>(null);
  const [checkoutFromWorkout, setCheckoutFromWorkout] = useState(false);
  const [staleWorkoutOpen, setStaleWorkoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [guideVersion, setGuideVersion] = useState(0);
  const [dataOpen, setDataOpen] = useState(false);
  const closeData = useCallback(() => setDataOpen(false), []);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [customExercises, setCustomExercises] = useState<CustomExercise[]>([]);
  const [progressHistory, setProgressHistory] = useState<Checkin[]>([]);
  const [progressOverview, setProgressOverview] = useState<ProgressOverview | null>(null);
  const [guideDataLoading, setGuideDataLoading] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const calendarRequest = useRef(0);
  const guideRequest = useRef(0);
  const activateSession = (next: Session) => {
    calendarRequest.current++; guideRequest.current++;
    photoDrafts.current.clear();
    guidePosition.current = { list: 0, detail: 0, collection: "all" };
    setGuideError(false); setCalendarError(false); setLaunch(undefined); scrollPositions.current = {};
    setCheckins([]); setProgressHistory([]); setTemplates([]); setCustomExercises([]); setProgressOverview(null);
    setWorkout(loadWorkout(next.kind === "discord" ? `discord:${next.user.id}` : "guest"));
    setSession(next);
  };

  const bootstrap = useCallback(() => {
    setLoading(true);
    setStartupError(false);
    Promise.all([
      api.config(),
      api.me().catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    ])
      .then(([appConfig, me]) => {
        setConfig(appConfig);
        if (me?.user) {
          localStorage.removeItem(GUEST_MODE_KEY);
          activateSession({ kind: "discord", user: me.user });
        } else if (localStorage.getItem(GUEST_MODE_KEY) === "true") {
          activateSession({ kind: "guest", user: guestUser });
        }
      }).catch(() => {
        if (!navigator.onLine && localStorage.getItem(GUEST_MODE_KEY) === "true") {
          setConfig({ configured: false, demo: false, guildId: "", channelId: "" });
          activateSession({ kind: "guest", user: guestUser });
        } else setStartupError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => bootstrap(), [bootstrap]);

  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const onHashChange = () => { setLaunch(undefined); setView(viewFromHash()); };
    window.addEventListener("hashchange", onHashChange);
    return () => { window.removeEventListener("hashchange", onHashChange); history.scrollRestoration = previous; };
  }, []);

  useLayoutEffect(() => {
    if (loading || !session) return;
    currentView.current = view;
    window.scrollTo({ top: launch && view === "guide" ? 0 : scrollPositions.current[view] ?? 0, behavior: "instant" });
    const savePosition = () => { scrollPositions.current[view] = window.scrollY; };
    window.addEventListener("scroll", savePosition, { passive: true });
    return () => window.removeEventListener("scroll", savePosition);
  }, [view, session, loading, launch]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

  const navigate = (next: View, action?: string) => {
    setProfileOpen(false);
    if (currentView.current !== next) scrollPositions.current[currentView.current] = window.scrollY;
    setLaunch(action);
    setView(next);
    const hash = next === "calendar" ? "#/" : `#/${next}`;
    if (window.location.hash !== hash) {
      if (window.history.state?.youLianOverlay) window.history.replaceState(null, "", hash);
      else window.history.pushState(null, "", hash);
    } else if (!action && currentView.current === next) window.scrollTo({ top: 0, behavior: "instant" });
  };

  const loadCalendar = useCallback(async (activeMonth: Date) => {
    if (!session) return;
    const requestId = ++calendarRequest.current;
    setCalendarLoading(true);
    setCalendarError(false);
    try {
      const activeMonthKey = monthKey(activeMonth);
      const records = session.kind === "guest"
        ? await loadGuestMonth(activeMonthKey)
        : (await api.calendar(activeMonthKey)).checkins;
      if (requestId === calendarRequest.current) setCheckins(records);
      else if (session.kind === "guest") revokeGuestPhotoUrls(records);
    } catch {
      if (requestId === calendarRequest.current) setCalendarError(true);
    } finally {
      if (requestId === calendarRequest.current) setCalendarLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) void loadCalendar(month);
  }, [loadCalendar, month, session]);

  const loadGuideData = useCallback(async () => {
    if (!session) return;
    const requestId = ++guideRequest.current;
    setGuideDataLoading(true);
    setGuideError(false);
    try {
      if (session.kind === "guest") {
        setProgressOverview(null);
        setTemplates(loadGuestTemplates());
        setCustomExercises(loadCustomExercises());
        const records = await loadGuestHistory();
        if (requestId === guideRequest.current) setProgressHistory(records); else revokeGuestPhotoUrls(records);
      } else {
        const [templateResult, progressResult, customResult] = await Promise.all([api.templates(), api.progress(), api.customExercises()]);
        if (requestId !== guideRequest.current) return;
        setTemplates(templateResult.templates);
        setCustomExercises(customResult.exercises);
        setProgressHistory(progressResult.checkins);
        setProgressOverview(progressResult.overview);
      }
    } catch {
      if (requestId === guideRequest.current) setGuideError(true);
    } finally {
      if (requestId === guideRequest.current) setGuideDataLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void loadGuideData();
  }, [loadGuideData, today]);

  const checkinsRef = useRef(checkins);
  checkinsRef.current = checkins;
  useEffect(() => () => revokeGuestPhotoUrls(checkins.filter(c => c.photoUrl && !checkinsRef.current.some(next => next.photoUrl === c.photoUrl))), [checkins]);
  const user = session?.user ?? null;
  const localOnly = session?.kind === "guest";

  const selectedCheckins = useMemo(
    () => checkins.filter((checkin) => checkin.date === selectedDate),
    [checkins, selectedDate],
  );

  const updateReaction = async (checkinId: string, reaction: ReactionKind | null) => {
    if (!session) return;
    try {
      const reactions = session.kind === "guest"
        ? await setGuestReaction(checkinId, reaction)
        : (await api.react(checkinId, reaction)).reactions;
      if (!reactions) return;
      const update = (records: Checkin[]) => records.map((checkin) => checkin.id === checkinId ? { ...checkin, reactions } : checkin);
      setCheckins(update);
      setProgressHistory(update);
    } catch {
      notify("回應沒有送出，請稍後再試。", true);
    }
  };

  const saveTemplate = async (name: string, items: WorkoutTemplateItem[], original?: WorkoutTemplate) => {
    if (!session || original?.builtIn) throw new Error("無法修改這張課表。");
    if (!name.trim() || name.length > 40 || !items.length || items.length > 20 || items.some(item =>
      !item.sets || item.sets > 20 || item.entries?.some(set => {
        const n = item.tracking === "reps" ? set.reps : set.durationSeconds;
        return n == null || !Number.isInteger(n) || n < 1 || n > (item.tracking === "reps" ? 1000 : 86400)
          || set.weight != null && (set.weight < 0 || set.weight > 1000);
      }))) throw new Error("請檢查課表名稱、組數及每組的次數、秒數與重量。");
    const template = session.kind === "guest"
      ? original ? updateGuestTemplate(original, name, items) : createGuestTemplate(name, items)
      : (await (original ? api.updateTemplate(original, name, items) : api.createTemplate(name, items))).template;
    setTemplates(current => [template, ...current.filter(t => t.id !== template.id)]);
    notify(session.kind === "guest" ? "課表已保存在這個瀏覽器。" : "課表已同步到你的帳號。");
    return template;
  };

  const removeTemplate = async (id: string) => {
    if (!session) return;
    if (session.kind === "guest") deleteGuestTemplate(id);
    else {
      const response = await api.deleteTemplate(id);
      if (!response.ok) throw new Error("Template delete failed");
    }
    setTemplates((current) => current.filter((template) => template.id !== id));
  };

  const createCustomExercise = async (input: Omit<CustomExercise, "id" | "createdAt">): Promise<CustomExercise> => {
    if (!session) throw new Error("Not signed in");
    const existing = customExercises.find(item => item.name.normalize('NFKC').trim().toLowerCase() === input.name.normalize('NFKC').trim().toLowerCase() && item.bodyPart === input.bodyPart && item.tracking === input.tracking);
    if (existing) return existing;
    const exercise = session.kind === "guest"
      ? { ...input, id: `custom-${crypto.randomUUID()}`, createdAt: new Date().toISOString() }
      : (await api.createCustomExercise(input)).exercise;
    if (session.kind === "guest") saveCustomExercise(exercise);
    setCustomExercises((current) => [exercise, ...current.filter(item => item.id !== exercise.id)]);
    return exercise;
  };

  const completedWorkoutSets = useMemo(
    () => workout.items.reduce((total, item) => total + item.entries.filter((entry) => entry.completed).length, 0),
    [workout.items],
  );

  useEffect(() => {
    if (workout.items.length > 0 && workout.workoutDate !== today && !drawerOpen && !dataOpen) setStaleWorkoutOpen(true);
    if (!workout.items.length || workout.workoutDate === today) setStaleWorkoutOpen(false);
  }, [workout.items.length, workout.workoutDate, today, drawerOpen, dataOpen]);

  const goToToday = () => {
    const today = todayKey();
    const todayDate = dateFromKey(today);
    setMonth(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
    setSelectedDate(today);
    navigate("calendar");
  };

  const showCurrentActivityMonth = () => {
    const today = dateFromKey(todayKey());
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    navigate("activity");
  };

  const changeMonth = (amount: number) => {
    const next = shiftMonth(month, amount);
    setMonth(next);
    setSelectedDate(dateKey(next));
  };

  const selectCalendarDate = (date: string) => {
    const selected = dateFromKey(date);
    if (monthKey(selected) !== monthKey(month)) setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    setSelectedDate(date);
    if (window.matchMedia("(max-width: 700px)").matches) {
      requestAnimationFrame(() => document.querySelector(".activity-rail")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    }
  };

  const save = async (draft: CheckinDraft, photo: File | null) => {
    if (!session) return;
    const result = session.kind === "guest"
      ? { ...(await saveGuestCheckin(draft, photo)), notificationQueued: false }
      : await api.saveCheckin(draft, photo);
    setCheckins((current) => {
      return [...current.filter(record => record.id !== result.record.id), result.record].sort(
        (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
      );
    });
    if (checkoutFromWorkout) {
      const remaining = remainingWorkout(workout, new Date().toISOString(), new Set(result.record.exercises.flatMap(exercise => exercise.entries?.map(entry => entry.id) ?? [])));
      if (remaining.items.length) { updateWorkout(remaining); if (remaining.workoutDate !== todayKey()) setStaleWorkoutOpen(true); }
      else setWorkout(clearWorkout(storageScope));
      setCheckoutFromWorkout(false);
      setDrawerPrefill(null);
    }
    setDrawerOpen(false);
    void loadGuideData();
    notify(
      !result.created ? "確認先前打卡已保存，沒有重複新增。未送出的組數仍保留。" : session.kind === "guest"
        ? "已新增一場訓練並保存在這個瀏覽器。"
        : result.notificationQueued
        ? "已新增一場訓練，Discord 通知已排入發送。"
        : "已新增一場訓練。Discord 通知尚未設定。",
    );
  };

  const updateWorkout = (next: WorkoutDraft) => {
    const today = todayKey();
    const startingFresh = workout.items.length === 0 && next.items.length > 0 && next.workoutDate !== today;
    const normalized = !next.items.length ? emptyWorkout()
      : startingFresh ? { ...next, workoutDate: today, startedAt: new Date().toISOString() } : next;
    const saved = normalized.checkoutRequestId && normalized.items === workout.items ? normalized
      : { ...normalized, updatedAt: new Date().toISOString() };
    try { saveWorkout(saved, storageScope); setWorkout(saved); return true; }
    catch { notify("瀏覽器儲存空間不足，這次訓練變更未保存。請先備份資料。", true); return false; }
  };

  const prepareWorkoutCheckout = (targetDate: string, useLastUpdateAsEnd: boolean) => {
    const items = completedExercises(workout.items);
    if (items.length === 0) {
      notify("至少完成一組後才能帶入今天打卡。", true);
      return;
    }
    const started = workout.trainingStartedAt ? new Date(workout.trainingStartedAt).getTime() : NaN;
    const lastUpdate = new Date(workout.updatedAt).getTime();
    const ended = useLastUpdateAsEnd && Number.isFinite(lastUpdate) ? lastUpdate : Date.now();
    const durationMinutes = Number.isFinite(started) ? Math.min(1440, Math.max(1, Math.round((ended - started) / 60_000))) : null;
    const target = dateFromKey(targetDate);
    setMonth(new Date(target.getFullYear(), target.getMonth(), 1));
    setSelectedDate(targetDate);
    const submissionId = workout.checkoutRequestId ?? crypto.randomUUID();
    if (!updateWorkout({ ...workout, checkoutRequestId: submissionId })) return;
    const draftKey = "you-lian:checkin-draft:v1:" + storageScope;
    const savedDraft = localStorage.getItem(draftKey + ":workout") ?? localStorage.getItem(draftKey);
    let pendingDraft: CheckinDraft | null = null;
    try { const parsed = JSON.parse(savedDraft ?? "null"); if (parsed?.submissionId === submissionId) pendingDraft = parsed; } catch { /* Ignore invalid local draft. */ }
    setDrawerPrefill({
      submissionId,
      date: targetDate,
      mode: "detailed",
      workoutType: pendingDraft?.workoutType ?? workoutTitle(workout.items),
      durationMinutes: pendingDraft?.durationMinutes ?? durationMinutes,
      note: pendingDraft?.note ?? null,
      exercises: items,
    });
    setCheckoutFromWorkout(true);
    setDrawerOpen(true);
  };

  const checkoutWorkout = () => {
    if (workout.workoutDate !== todayKey()) {
      setStaleWorkoutOpen(true);
      return;
    }
    prepareWorkoutCheckout(workout.workoutDate, false);
  };

  const beginToday = (template?: WorkoutTemplate) => {
    const fresh = !workout.items.length;
    if (!fresh && workout.workoutDate !== todayKey()) { setStaleWorkoutOpen(true); return; }
    const base = fresh ? emptyWorkout() : workout;
    const items = fresh && template ? addTemplate(base, template, progressHistory, storageScope) : base.items;
    const next = unfinishedMovement(items, base.activeItemKey);
    if (!next) { if (items.length) checkoutWorkout(); return; }
    if (!updateWorkout({ ...base, items, activeItemKey: itemKey(next), trainingStartedAt: base.trainingStartedAt ?? new Date().toISOString() })) return;
    if (template && fresh) {
      try { rememberProgram(storageScope, template.id); }
      catch { notify("已開始訓練，最近使用的課表未能保存。", true); }
    }
    navigate("guide", "resume");
  };

  const continueToday = () => {
    if (completedWorkoutSets || !workout.items.length) return;
    if (!updateWorkout({ ...emptyWorkout(), items: workout.items })) return;
    setStaleWorkoutOpen(false);
    goToToday();
    notify("已把未完成的內容帶到今天，可以繼續訓練。");
  };

  const openTodayCheckin = () => {
    goToToday();
    setDrawerPrefill(null);
    setCheckoutFromWorkout(false);
    setDrawerOpen(true);
  };

  const openDetailedWorkout = () => {
    closeDrawer();
    navigate("guide");
    setToast(null);
  };

  const finishPreviousWorkout = () => {
    setStaleWorkoutOpen(false);
    prepareWorkoutCheckout(workout.workoutDate, true);
  };

  const startTodayWorkout = () => {
    const empty = clearWorkout(storageScope);
    setWorkout(empty);
    setStaleWorkoutOpen(false);
    navigate("guide");
    notify("已清空前次未送出的訓練，可以開始今天的紀錄。");
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setDrawerPrefill(null);
    setCheckoutFromWorkout(false);
  };

  const logout = async () => {
    calendarRequest.current++; guideRequest.current++;
    photoDrafts.current.clear();
    if (session?.kind === "guest") {
      localStorage.removeItem(GUEST_MODE_KEY);
      setCheckins([]);
      setView("calendar");
      setSession(null);
      setWorkout(emptyWorkout());
      return;
    }
    await api.logout();
    window.location.reload();
  };

  const enterGuestMode = () => {
    localStorage.setItem(GUEST_MODE_KEY, "true");
    setView("calendar");
    activateSession({ kind: "guest", user: guestUser });
  };

  if (startupError) return <div className="app-loading app-loading--error"><Brand /><X size={28} /><strong>目前無法載入 YOU LIAN</strong><span>請確認網路後再試一次。</span><button className="primary-button" onClick={bootstrap}>重新嘗試</button></div>;
  if (loading || !config) return <div className="app-loading"><Brand /><span>載入中</span></div>;
  if (!user) {
    const authError = new URLSearchParams(window.location.search).get("auth_error");
    return <LoginScreen config={config} authError={authError} onGuest={enterGuestMode} />;
  }

  const calendarFailure = <div className="load-failure" role="alert"><CircleAlert size={20} />月曆載入失敗，請稍後再試。<button onClick={() => void loadCalendar(month)}>重試</button></div>;
  return (
    <div className="app-shell">
      <header className="site-header">
        <Brand />
        <nav aria-label="主要導覽">
          <button className={view === "calendar" ? "nav-button nav-button--active" : "nav-button"} onClick={() => navigate("calendar")} aria-current={view === "calendar" ? "page" : undefined}>日曆</button>
          <button className={view === "activity" ? "nav-button nav-button--active" : "nav-button"} onClick={() => navigate("activity")} aria-current={view === "activity" ? "page" : undefined}>{localOnly ? "我的紀錄" : "好友動態"}</button>
          <button className={view === "guide" ? "nav-button nav-button--active" : "nav-button"} onClick={() => navigate("guide")} aria-current={view === "guide" ? "page" : undefined}>健身指引</button>
        </nav>
        <div className="site-header__actions">
          <button className="primary-button" onClick={openTodayCheckin}>今天有練</button>
          <div ref={profileRef} className="user-control profile-control">
            <button className="profile-trigger" onClick={() => setProfileOpen((current) => !current)} aria-expanded={profileOpen} aria-haspopup="menu">
              <Avatar user={user} /><span>{localOnly ? "訪客 · 本機" : user.displayName}</span><ChevronDown size={16} />
            </button>
            {profileOpen ? <div className="profile-menu" role="menu"><div><Avatar user={user} /><span><strong>{localOnly ? "訪客模式" : user.displayName}</strong><small>{localOnly ? "資料只在此瀏覽器" : "Discord 伺服器成員"}</small></span></div><button role="menuitem" onClick={() => { setProfileOpen(false); setDataOpen(true); }}>{localOnly ? "資料備份與通知" : "同步與通知"}</button><button role="menuitem" onClick={() => void logout()}><LogOut size={18} />{localOnly ? "離開訪客模式" : "登出"}</button></div> : null}
          </div>
        </div>
      </header>
      {loadWorkout("unclaimed").items.length > 0 && workout.items.length === 0 ? <button className="legacy-draft-banner" onClick={() => setDataOpen(true)}>找到舊版訓練草稿，請確認身分後恢復</button> : null}

      {guideError && <div className="load-failure" role="alert"><CircleAlert size={20} />課表與進度暫時載入失敗。<button onClick={() => void loadGuideData()}>重試</button></div>}
      {view === "calendar" ? (
        <main>
          <HeroCarousel />
          <TodayTraining today={today} storageScope={storageScope} workout={workout} templates={templates} loading={guideDataLoading} failed={guideError}
            onBegin={beginToday} onGuide={action => navigate("guide", action)} />
          {calendarError ? calendarFailure : <div className={`workspace${calendarLoading ? " workspace--loading" : ""}`}>
            <Calendar
              month={month}
              checkins={checkins}
              selectedDate={selectedDate}
              onSelectDate={selectCalendarDate}
              onPreviousMonth={() => changeMonth(-1)}
              onNextMonth={() => changeMonth(1)}
              onToday={goToToday}
            />
            <ActivityRail date={selectedDate} checkins={selectedCheckins} localOnly={localOnly} onReact={updateReaction} />
          </div>}
        </main>
      ) : view === "activity" ? <main>
        <div className="activity-progress-link"><button onClick={() => setProgressOpen(true)}><ChartNoAxesColumn size={19} />我的訓練進度</button></div>
        {calendarError ? calendarFailure : <FriendFeed month={month} checkins={checkins} localOnly={localOnly} onReact={updateReaction} onPreviousMonth={() => changeMonth(-1)} onNextMonth={() => changeMonth(1)} onToday={showCurrentActivityMonth} />}</main> : (
        <TrainingGuide position={guidePosition} launch={launch} onStale={() => setStaleWorkoutOpen(true)} dataError={guideError} key={`${storageScope}:${guideVersion}`} storageScope={storageScope} workout={workout} templates={templates} history={progressHistory} overview={progressOverview} dataLoading={guideDataLoading} customExercises={customExercises} onCreateCustomExercise={createCustomExercise} onWorkoutChange={updateWorkout} onCheckout={checkoutWorkout} onSaveTemplate={saveTemplate} onDeleteTemplate={removeTemplate} />
      )}

      <footer className="site-footer">{localOnly ? <TabletSmartphone size={18} /> : <Users size={18} />}<span>{localOnly ? "訪客模式 · 資料只保存在這個瀏覽器" : "只顯示「今天有練」伺服器成員的動態"}</span></footer>
      <nav className="mobile-nav" aria-label="行動版導覽">
        <button className={view === "calendar" ? "mobile-nav__button mobile-nav__button--active" : "mobile-nav__button"} onClick={() => navigate("calendar")} aria-current={view === "calendar" ? "page" : undefined}><CalendarDays size={20} /><span>日曆</span></button>
        <button className={view === "activity" ? "mobile-nav__button mobile-nav__button--active" : "mobile-nav__button"} onClick={() => navigate("activity")} aria-current={view === "activity" ? "page" : undefined}>{localOnly ? <NotebookTabs size={20} /> : <Users size={20} />}<span>{localOnly ? "我的紀錄" : "好友動態"}</span></button>
        <button className={view === "guide" ? "mobile-nav__button mobile-nav__button--active" : "mobile-nav__button"} onClick={() => navigate("guide")} aria-current={view === "guide" ? "page" : undefined}><Dumbbell size={20} /><span>健身指引</span></button>
      </nav>
      {drawerOpen ? <CheckinDrawer photoDrafts={photoDrafts.current} storageScope={storageScope} date={selectedDate} prefill={drawerPrefill} onClose={closeDrawer} onSave={save} localOnly={localOnly} onDetailedRequested={openDetailedWorkout} /> : null}
      {dataOpen ? <DataManagementDialog onTemplates={() => { setDataOpen(false); setGuideVersion(v => v + 1); navigate("guide", "custom"); }} localOnly={localOnly} workout={workout} onRestore={draft => { saveWorkout(draft, storageScope); setWorkout(draft); }} onRefresh={() => { setWorkout(loadWorkout(storageScope)); void loadCalendar(month); void loadGuideData(); }} onClose={closeData} /> : null}
      {staleWorkoutOpen ? <StaleWorkoutDialog unit={isCardioSequence(workout.items) ? "段" : "組"} onContinue={continueToday} remaining={workout.items.reduce((sum, item) => sum + item.entries.filter(entry => !entry.completed).length, 0)} date={workout.workoutDate} completedSets={completedWorkoutSets} onFinishPrevious={finishPreviousWorkout} onStartToday={startTodayWorkout} onClose={() => setStaleWorkoutOpen(false)} /> : null}
      {progressOpen && <TrainingSheet title="我的訓練進度" onClose={() => setProgressOpen(false)}>
        <div className="training-sheet__body"><ProgressPanel scope={storageScope} history={progressHistory} overview={progressOverview} loading={guideDataLoading} error={guideError} /></div>
      </TrainingSheet>}
      {toast && <div className={toast.error ? "toast toast--error" : "toast"} role={toast.error ? "alert" : "status"}>
        {toast.error ? <CircleAlert size={20} /> : <Check size={18} strokeWidth={3} />}{toast.message}
      </div>}
    </div>
  );
}

export default App;
