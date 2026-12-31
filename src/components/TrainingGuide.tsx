import {
  ArrowLeft,
  BookOpen,
  SlidersHorizontal,
  Check,
  ChevronRight,
  CircleAlert,
  LibraryBig,
  ExternalLink,
  Play,
  Plus,
  Search,
  Star,
  ListChecks,
  ArrowRightLeft,
  PlayCircle,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import { todayKey } from "../lib/date";
import { bodyParts, equipmentOptions, exercises } from "../data/exercises";
import { builtInWorkoutTemplates, preparationRoutines } from "../data/workoutTemplates";
import { latestExerciseSetEntries, progressSuggestion } from "../lib/progress";
import { addTemplate, canCompleteSet, itemKey, phaseLabels, templateItems, unfinishedMovement } from "../lib/workoutPlan";
import { recordingNames, recordingOptions } from "../lib/equipment";
import { currentGear, preferredDose, rememberGear } from "../lib/gearPreferences";
import type { Recording, BodyPart, Checkin, CustomExercise, Equipment, ExerciseSetEntry, GuideExercise, WorkoutDraft, WorkoutItem, WorkoutTemplate, SaveTemplate } from "../types";
import { EquipmentIcon } from "./EquipmentIcon";
import { ExerciseDiagram } from "./ExerciseDiagram";
import { WorkoutSetEditor } from "./WorkoutSetEditor";
import { RestTimer } from "./RestTimer";
import { type Countdown, startTimer, timerOwner } from "../lib/timer";
import { CardioTraining } from "./CardioTraining";
import { isCardio, isCardioSequence } from "../lib/cardio";
import { substituteMovement } from "../lib/substitution";
import { ReplaceMovement } from "./ReplaceMovement";
import { describeSet } from "../lib/recordDisplay";
import { TrainingLibraryDialog } from "./TrainingLibraryDialog";
import { TrainingSheet } from "./TrainingSheet";
import { ExerciseGuideSheet } from "./ExerciseGuideSheet";
import { WorkoutPlanSheet } from "./WorkoutPlanSheet";
import { EquipmentGuidance } from "./EquipmentGuidance";
import { exerciseAliases, videoNeedsReview, videoFrameClass } from "../lib/exerciseGuidance";
import { loadMovementPreferences, saveMovementPreferences } from "../lib/movementPreferences";
import { AiWorkoutSheet } from './AiWorkoutSheet';

export type GuidePosition = { list: number; detail: number; collection: "all" | "favorites" | "recent" };

type TrainingGuideProps = {
  position: React.RefObject<GuidePosition>;
  storageScope: string;
  overview: import("../types").ProgressOverview | null;
  workout: WorkoutDraft;
  onWorkoutChange: (workout: WorkoutDraft) => boolean;
  onStale: () => void;
  launch?: string;
  dataError: boolean;
  onCheckout: () => void;
  templates: WorkoutTemplate[];
  history: Checkin[];
  dataLoading: boolean;
  onSaveTemplate: SaveTemplate;
  onDeleteTemplate: (id: string) => Promise<void>;
  customExercises: CustomExercise[];
  onCreateCustomExercise: (input: Omit<CustomExercise, "id" | "createdAt">) => Promise<CustomExercise>;
};

type TimerState = Countdown | null;

type GuideState = {
  selectedId: string;
  bodyPart: "全部" | BodyPart;
  equipment: "全部" | Equipment;
  query: string;
  timer: TimerState;
};

const GUIDE_STATE_KEY = "you-lian:guide-state:v1";

function loadGuideState(storageScope: string): GuideState {
  const fallback: GuideState = { selectedId: exercises[0].id, bodyPart: "全部", equipment: "全部", query: "", timer: null };
  try {
    const parsed = JSON.parse(localStorage.getItem(`${GUIDE_STATE_KEY}:${storageScope}`) ?? "null") as Partial<GuideState> | null;
    if (!parsed) return fallback;
    return {
      selectedId: typeof parsed.selectedId === "string" ? parsed.selectedId : fallback.selectedId,
      bodyPart: bodyParts.includes(parsed.bodyPart as "全部" | BodyPart) ? parsed.bodyPart as "全部" | BodyPart : "全部",
      equipment: equipmentOptions.includes(parsed.equipment as "全部" | Equipment) ? parsed.equipment as "全部" | Equipment : "全部",
      query: typeof parsed.query === "string" ? parsed.query : "",
      timer: parsed.timer && typeof parsed.timer.deadline === "number" && typeof parsed.timer.seconds === "number" && typeof parsed.timer.entryId === "string" ? parsed.timer as TimerState : null,
    };
  } catch {
    return fallback;
  }
}

function makeEntry(exercise: GuideExercise, previous?: ExerciseSetEntry): ExerciseSetEntry {
  return {
    ...previous,
    id: crypto.randomUUID(),
    weight: previous?.weight ?? null,
    reps: exercise.tracking === "reps" ? previous?.reps ?? exercise.recommendation.reps : null,
    durationSeconds: exercise.tracking === "time" ? previous?.durationSeconds ?? exercise.recommendation.durationSeconds : null,
    completed: false,
  };
}

function makeMovementEntries(
  scope: string,
  movement: { recording?: Recording; id: string; name: string; tracking: "reps" | "time"; sets: number; reps: number | null; durationSeconds: number | null },
  history: Checkin[],
  phase: "warmup" | "main" | "cooldown" = "main",
): ExerciseSetEntry[] {
  const previous = latestExerciseSetEntries(movement.id, movement.name, phase, history, currentGear(scope, movement.id));
  const values = previous ?? Array.from({ length: movement.sets }, () => ({ weight: null, reps: movement.reps, durationSeconds: movement.durationSeconds }));
  return values.slice(0, 100).map((entry) => preferredDose(scope, { exerciseId: movement.id, exerciseName: movement.name, tracking: movement.tracking }, {
    ...entry,
    id: crypto.randomUUID(),
    weight: entry.weight,
    reps: movement.tracking === "reps" ? entry.reps ?? movement.reps : null,
    durationSeconds: movement.tracking === "time" ? entry.durationSeconds ?? movement.durationSeconds : null,
    completed: false,
  }, movement.recording));
}

function RestIntervalControl({ item, recommendedSeconds, disabled, onChange }: {
  item: WorkoutItem;
  recommendedSeconds: number;
  disabled: boolean;
  onChange: (seconds: number) => void;
}) {
  return <section className="rest-interval-control" aria-label="組間休息設定">
    <div><strong>預設組間休息</strong><small>動作建議 {recommendedSeconds} 秒</small></div>
    <div className="rest-interval-control__input">
      <button type="button" aria-label="縮短預設休息 15 秒" disabled={disabled || item.restSeconds <= 0} onClick={() => onChange(Math.max(0, item.restSeconds - 15))}>−15</button>
      <input aria-label="組間休息秒數" type="number" min="0" max="3600" step="1" inputMode="numeric" disabled={disabled} value={item.restSeconds} onChange={(event) => {
        const next = event.currentTarget.valueAsNumber;
        if (Number.isInteger(next) && next >= 0 && next <= 3600) onChange(next);
      }} />
      <span>秒</span>
      <button type="button" aria-label="延長預設休息 15 秒" disabled={disabled || item.restSeconds >= 3600} onClick={() => onChange(Math.min(3600, item.restSeconds + 15))}>+15</button>
    </div>
  </section>;
}

function SessionNoteField({ item, disabled, onChange }: { item: WorkoutItem; disabled: boolean; onChange: (value: string) => void }) {
  const value = item.sessionNote ?? "";
  return <label className="session-note-field">
    <span><strong>本次備註</strong><small>選填，打卡後可見</small></span>
    <textarea aria-label="本次動作備註" maxLength={200} rows={1} disabled={disabled} value={value} onChange={(event) => onChange(event.currentTarget.value)} placeholder="記下這次的狀態或調整…" />
    <small className="session-note-field__count">{value.length} / 200</small>
  </label>;
}

function normalizeQuery(query: string) {
  return query.trim().normalize("NFKC").toLowerCase().replace(/-/g, " ");
}

function completedCount(item: WorkoutItem): number {
  return item.entries.filter((entry) => entry.completed).length;
}

function youtubeThumbnail(embedUrl: string): string | null {
  const videoId = embedUrl.match(/\/embed\/([^?&/]+)/)?.[1];
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

export function TrainingGuide({ position, storageScope, workout, templates, history, overview, dataLoading, customExercises, onCreateCustomExercise, onWorkoutChange, onCheckout, onSaveTemplate, onDeleteTemplate, onStale, launch, dataError }: TrainingGuideProps) {
  const [initialGuideState] = useState(() => loadGuideState(storageScope));
  const [selectedId, setSelectedId] = useState(initialGuideState.selectedId);
  const [bodyPart, setBodyPart] = useState<"全部" | BodyPart>(initialGuideState.bodyPart);
  const [equipment, setEquipment] = useState<"全部" | Equipment>(initialGuideState.equipment);
  const [query, setQuery] = useState(initialGuideState.query);
  const [timer, setTimer] = useState<TimerState>(() => workout.workoutDate === todayKey() && timerOwner(initialGuideState.timer, workout.items) ? initialGuideState.timer : null);
  const [replacement, setReplacement] = useState<string | null>(null);
  const [category, setCategory] = useState(launch?.startsWith("category:") ? launch.slice(9) : undefined);
  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const [basketOpen, setBasketOpen] = useState(launch === "plan");
  const [aiOpen, setAiOpen] = useState(false);
  const [videoActive, setVideoActive] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(!!category || launch === "library" || launch === "custom");
  const [trainingMode, setTrainingMode] = useState(launch === "resume");
  const lastPosition = useRef<{ page: number; list: number; detail: number } | null>(null);
  const owner = timerOwner(timer, workout.items);
  const [trainingId, setTrainingId] = useState<string | null>(() =>
    launch === "resume" && owner ? itemKey(owner) : workout.activeItemKey ?? null);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [addedName, setAddedName] = useState("");
  const [movementPreferences, setMovementPreferences] = useState(() => loadMovementPreferences(storageScope));
  const [movementCollection, setMovementCollection] = useState(() => position.current.collection);
  const rememberMovement = (id: string) => updateMovementPreferences({ ...movementPreferences, recent: [id, ...movementPreferences.recent.filter(value => value !== id)].slice(0, 8) });
  const updateMovementPreferences = (next: typeof movementPreferences) => {
    try { saveMovementPreferences(storageScope, next); setMovementPreferences(next); }
    catch { setNotice("瀏覽器空間不足，動作收藏未保存。"); }
  };
  const [clock, setClock] = useState(Date.now());
  const [undoItems, setUndoItems] = useState<WorkoutItem[] | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customBodyPart, setCustomBodyPart] = useState<BodyPart>("胸");
  const [customTracking, setCustomTracking] = useState<"reps" | "time">("reps");
  const [customMode, setCustomMode] = useState<Recording | "">("");
  const [customBusy, setCustomBusy] = useState(false);
  const [customError, setCustomError] = useState("");
  const [libraryLaunch, setLibraryLaunch] = useState(launch);
  const closeLibrary = useCallback(() => { setLibraryOpen(false); setCategory(undefined); setLibraryLaunch(undefined); }, []);
  useEffect(() => {
    if (!notice && !addedName) return;
    const delay = window.setTimeout(() => { setNotice(""); setAddedName(""); }, notice ? 5200 : 2400);
    return () => window.clearTimeout(delay);
  }, [notice, addedName]);

  useEffect(() => {
    try { localStorage.setItem(`${GUIDE_STATE_KEY}:${storageScope}`, JSON.stringify({ selectedId, bodyPart, equipment, query, timer } satisfies GuideState)); }
    catch { setNotice("無法保存目前倒數與篩選設定。"); }
  }, [bodyPart, equipment, query, selectedId, timer, storageScope]);

  useEffect(() => setVideoActive(false), [selectedId]);

  useEffect(() => {
    if (!workout.items.length || !workout.trainingStartedAt) setTrainingMode(false);
    if (!workout.items.length) setNotice("");
    if (timer && !timerOwner(timer, workout.items)) setTimer(null);
  }, [workout.items, workout.trainingStartedAt, timer]);

  const staleWorkout = workout.items.length > 0 && workout.workoutDate !== todayKey();
  useLayoutEffect(() => {
    if (staleWorkout) { setTrainingMode(false); setTimer(null); }
    document.body.classList.toggle("training-mode-open", trainingMode && !staleWorkout);
    return () => document.body.classList.remove("training-mode-open");
  }, [trainingMode, staleWorkout]);
  useEffect(() => {
    if (!trainingMode) return;
    const interval = window.setInterval(() => setClock(Date.now()), 15000);
    return () => window.clearInterval(interval);
  }, [trainingMode]);

  const needle = normalizeQuery(query);
  const candidates = useMemo(() => exercises.filter(e =>
    !exerciseAliases[e.id] && (bodyPart === "全部" || e.bodyParts.includes(bodyPart))
    && (movementCollection === "all" || movementPreferences[movementCollection].includes(e.id))
    && (!needle || normalizeQuery(`${e.name} ${e.equipment} ${e.bodyParts.join(" ")} ${e.id}`).includes(needle))
  ), [bodyPart, needle, movementCollection, movementPreferences]);
  const customCandidates = customExercises.filter(item => !exercises.some(e => e.id === item.id)
    && (bodyPart === "全部" || bodyPart === item.bodyPart)
    && (movementCollection === "all" || movementPreferences[movementCollection].includes(item.id))
    && (!needle || normalizeQuery(`${item.name} ${item.bodyPart} 自訂動作`).includes(needle)));
  const filteredCustom = equipment === "全部" ? customCandidates : [];
  const matchesEquipment = (e: GuideExercise, option: "全部" | Equipment) => option === "全部" || e.equipment === option || option === "徒手" && e.equipment === "瑜珈墊";
  const filtered = candidates.filter(e => matchesEquipment(e, equipment));
  const totalResults = filtered.length + filteredCustom.length;
  const contextualEquipmentCounts = useMemo(() => new Map(equipmentOptions.map(option =>
    [option, candidates.filter(e => matchesEquipment(e, option)).length + (option === "全部" ? customCandidates.length : 0)])), [candidates, customCandidates.length]);
  const clearFilters = () => { setQuery(""); setBodyPart("全部"); setEquipment("全部"); setMovementCollection("all"); };
  const emptyMessage = movementCollection === "favorites" && !movementPreferences.favorites.length
    ? "還沒有收藏。點動作旁的星號，就能在這裡找到它。"
    : movementCollection === "recent" && !movementPreferences.recent.length
      ? "還沒有最近查看的動作。開啟動作指引後會顯示在這裡。"
      : "沒有符合的動作，換個關鍵字或篩選條件看看。";

  const selected = filtered.find((exercise) => exercise.id === selectedId) ?? filtered[0] ?? null;
  const activeItem = selected ? workout.items.find((item) => item.exerciseId === selected.id) ?? null : null;
  const totalSets = workout.items.reduce((total, item) => total + item.entries.length, 0);
  const completedSets = workout.items.reduce((total, item) => total + completedCount(item), 0);
  const suggestion = useMemo(() => selected ? progressSuggestion(selected, history, currentGear(storageScope, selected.id)) : null, [history, selected, storageScope, activeItem?.entries]);
  const allTemplates = useMemo(() => [...builtInWorkoutTemplates, ...preparationRoutines, ...templates], [templates]);
  const currentItem = workout.items.find(item => itemKey(item) === trainingId) ?? workout.items.find((item) => item.entries.some((entry) => !entry.completed)) ?? workout.items[0] ?? null;
  const currentEntry = currentItem?.entries.find((entry) => !entry.completed) ?? currentItem?.entries.at(-1) ?? null;
  const currentItemIndex = currentItem ? workout.items.findIndex(item => itemKey(item) === itemKey(currentItem)) : -1;
  const restLabel = owner && timer ? `${owner.exerciseName} · 第 ${owner.entries.findIndex(e => e.id === timer.entryId) + 1} 組` : "";
  const replaceItem = workout.items.find(m => itemKey(m) === replacement);
  const resumeItem = owner ?? unfinishedMovement(workout.items, workout.activeItemKey) ?? workout.items[0];
  const focusKey = currentItem && itemKey(currentItem);
  useLayoutEffect(() => {
    if (trainingMode) window.scrollTo({ top: 0, behavior: "instant" });
    else if (lastPosition.current) {
      const { page, list, detail } = lastPosition.current;
      listRef.current?.scrollTo({ top: list });
      detailRef.current?.scrollTo({ top: detail });
      window.scrollTo({ top: page, behavior: "instant" });
      lastPosition.current = null;
    }
  }, [trainingMode, focusKey]);
  useLayoutEffect(() => { detailRef.current?.scrollTo({ top: 0 }); }, [selected?.id]);
  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
    position.current.collection = movementCollection;
  }, [bodyPart, equipment, query, movementCollection, position]);
  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: position.current.list });
    detailRef.current?.scrollTo({ top: position.current.detail });
  }, [position]);

  const updateItems = (items: WorkoutItem[], focus?: string) => {
    if (staleWorkout) { onStale(); return false; }
    if (items.length > 20) { setNotice("單次課表最多 20 個動作，請先儲存已完成內容再加入。"); return false; }
    setNotice(""); setAddedName("");
    setUndoItems(null);
    const updated = onWorkoutChange({ ...workout, items, activeItemKey: focus ?? workout.activeItemKey, updatedAt: new Date().toISOString() });
    if (updated && focus) {
      setTrainingId(focus);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    return updated;
  };

  const updateItem = (key: string, patch: Partial<WorkoutItem>) => {
    if (staleWorkout) return;
    updateItems(workout.items.map((item) => itemKey(item) === key ? { ...item, ...patch } : item));
  };

  const patchSet = (target: WorkoutItem, id: string, patch: Partial<ExerciseSetEntry>) => {
    if (staleWorkout) return false;
    return updateItems(workout.items.map(item => item !== target ? item : {
      ...item, entries: item.entries.map(entry => {
        if (entry.id !== id) return entry;
        const next = { ...entry, ...patch };
        if (!canCompleteSet(item.tracking, next)) next.completed = false;
        if (!next.completed || entry.durationSeconds !== next.durationSeconds) delete next.actualSeconds;
        return next;
      }),
    }));
  };
  const updateTrainingEntry = (id: string, patch: Partial<ExerciseSetEntry>) =>
    currentItem && patchSet(currentItem, id, patch);
  const completeTrainingEntry = (entry: ExerciseSetEntry) => {
    if (!currentItem || staleWorkout) return;
    if (updateTrainingEntry(entry.id, { completed: !entry.completed })) {
      setTimer(entry.completed ? null : startTimer(entry, "rest", currentItem.restSeconds));
    }
  };

  const createCustomExercise = async () => {
    const name = customName.trim();
    if (!name || staleWorkout || customBusy) return;
    setCustomBusy(true);
    setCustomError("");
    try {
    const custom = await onCreateCustomExercise({ name, bodyPart: customBodyPart, tracking: customTracking, restSeconds: 60 });
    if (customMode) {
      try { rememberGear(storageScope, custom.id, { ...currentGear(storageScope, custom.id), recording: customMode }); }
      catch { setNotice("未能保存器材偏好。"); }
    }
    if (!updateItems([...workout.items, {
      instanceId: crypto.randomUUID(), exerciseId: custom.id, exerciseName: custom.name, bodyPart: custom.bodyPart, tracking: custom.tracking,
      restSeconds: custom.restSeconds, custom: true,
      entries: makeMovementEntries(storageScope, { id: custom.id, name: custom.name, recording: customMode || undefined, tracking: custom.tracking, sets: 1, reps: custom.tracking === "reps" ? 10 : null, durationSeconds: custom.tracking === "time" ? 30 : null }, history),
    }])) return;
    setCustomName(""); setCustomMode("");
    setCustomOpen(false);
    setBasketOpen(true);
    } catch {
      setCustomError("無法儲存自訂動作，請稍後再試。輸入內容已保留。");
    } finally {
      setCustomBusy(false);
    }
  };

  const startExercise = () => {
    if (!selected || activeItem || staleWorkout) return;
    updateItems([
      ...workout.items,
      {
        instanceId: crypto.randomUUID(), exerciseId: selected.id,
        exerciseName: selected.name,
        bodyPart: selected.bodyParts[0],
        tracking: selected.tracking,
        restSeconds: selected.recommendation.restSeconds,
        entries: makeMovementEntries(storageScope, { id: selected.id, name: selected.name, tracking: selected.tracking, sets: selected.recommendation.sets, reps: selected.recommendation.reps, durationSeconds: selected.recommendation.durationSeconds }, history),
      },
    ]);
  };

  const addExercise = (exercise: GuideExercise) => {
    if (staleWorkout || workout.items.some(item => item.exerciseId === exercise.id)) return;
    if (updateItems([...workout.items, { instanceId: crypto.randomUUID(), exerciseId: exercise.id, exerciseName: exercise.name, bodyPart: exercise.bodyParts[0], tracking: exercise.tracking, restSeconds: exercise.recommendation.restSeconds, entries: makeMovementEntries(storageScope, { id: exercise.id, name: exercise.name, tracking: exercise.tracking, sets: exercise.recommendation.sets, reps: exercise.recommendation.reps, durationSeconds: exercise.recommendation.durationSeconds }, history) }])) setAddedName(exercise.name);
  };
  const openTraining = (id: string) => {
    if (staleWorkout) { onStale(); return; }
    if (!onWorkoutChange({ ...workout, activeItemKey: id, trainingStartedAt: workout.trainingStartedAt || new Date().toISOString() })) return;
    if (!trainingMode) lastPosition.current = { page: window.scrollY, list: listRef.current?.scrollTop ?? 0, detail: detailRef.current?.scrollTop ?? 0 };
    if (owner && itemKey(owner) !== id) setTimer(null);
    setClock(Date.now()); setTrainingId(id); setBasketOpen(false); setTrainingMode(true);
  };

  const updateEntry = (id: string, patch: Partial<ExerciseSetEntry>) =>
    activeItem && patchSet(activeItem, id, patch);
  const completeEntry = (entry: ExerciseSetEntry) => {
    if (!activeItem || staleWorkout) return;
    if (updateEntry(entry.id, { completed: !entry.completed })) {
      setTimer(entry.completed ? null : startTimer(entry, "rest", activeItem.restSeconds));
    }
  };

  const addSet = () => {
    if (!selected || staleWorkout) return;
    if (!activeItem) {
      startExercise();
      return;
    }
    if (activeItem.entries.length >= 20) return;
    const previous = activeItem.entries.at(-1);
    updateItems(workout.items.map((item) => activeItem && itemKey(item) === itemKey(activeItem)
      ? { ...item, entries: [...item.entries, makeEntry(selected, previous)] }
      : item));
  };

  const removeEntry = (entryId: string) => {
    if (!selected || staleWorkout) return;
    updateItems(workout.items.flatMap((item) => {
      if (item.exerciseId !== selected.id) return [item];
      const entries = item.entries.filter((entry) => entry.id !== entryId);
      return entries.length > 0 ? [{ ...item, entries }] : [];
    }));
    setUndoItems(workout.items);
  };

  const removeTrainingEntry = (id: string) => {
    updateItems(workout.items.map(item => ({ ...item, entries: item.entries.filter(entry => entry.id !== id) })).filter(item => item.entries.length > 0));
    setUndoItems(workout.items);
  };
  const undo = undoItems ? <button className="plan-add" onClick={() => updateItems(undoItems)}>復原剛才刪除的內容</button> : null;

  const applyTemplate = (template: WorkoutTemplate) => {
    if (!updateItems(addTemplate(workout, template, history, storageScope))) return false;
    closeLibrary();
    setBasketOpen(true);
    return true;
  };

  const saveCurrentTemplate = async (name: string) => {
    await onSaveTemplate(name, templateItems(workout));
  };

  const guideExercise = exercises.find(exercise => exercise.id === guideId);
  const overlays = <>
    {basketOpen ? <WorkoutPlanSheet onStale={() => { setBasketOpen(false); onStale(); }} onReplace={setReplacement} onAi={() => setAiOpen(true)} workout={workout} stale={staleWorkout} onSave={saveCurrentTemplate} onClose={() => setBasketOpen(false)} onStart={openTraining} onGuide={setGuideId} onChange={next => { setNotice(""); setAddedName(""); setUndoItems(null); return onWorkoutChange(next); }} onBrowse={() => { setBasketOpen(false); setTrainingMode(false); }} onCheckout={() => { setBasketOpen(false); onCheckout(); }} /> : null}
    {aiOpen ? <AiWorkoutSheet onSave={onSaveTemplate} scope={storageScope} workout={workout} customs={customExercises.map(c => ({ ...c, recording: currentGear(storageScope, c.id).recording }))} onCreate={onCreateCustomExercise} onClose={() => setAiOpen(false)} onImport={items => { if (staleWorkout) throw new Error('請先處理前次未完成的訓練'); if (!updateItems([...workout.items, ...items])) throw new Error('無法儲存，請先檢查瀏覽器空間。'); setBasketOpen(true); }} /> : null}
    {guideExercise ? <ExerciseGuideSheet key={guideExercise.id} exercise={guideExercise} onClose={() => setGuideId(null)} added={workout.items.some(item => item.exerciseId === guideExercise.id)} onAdd={trainingMode || basketOpen ? undefined : () => addExercise(guideExercise)} /> : null}
    {replaceItem && <ReplaceMovement item={replaceItem} onClose={() => setReplacement(null)} onReplace={(target, weight) => {
      const next = substituteMovement(workout.items, itemKey(replaceItem), target, weight);
      const active = trainingMode && replaceItem === currentItem;
      if (!updateItems(next.items, active ? next.targetKey : undefined)) throw new Error("訓練未保存，請檢查瀏覽器空間。");
      if (replaceItem === owner) setTimer(null);
      setReplacement(null);
    }} />}
  </>;

  if (trainingMode && currentItem && currentEntry && !staleWorkout) {
    const nextItem = workout.items[currentItemIndex + 1] ?? null;
    const nextSet = currentItem.entries.findIndex(entry => !entry.completed);
    const elapsedMinutes = workout.trainingStartedAt ? Math.max(0, Math.floor((clock - new Date(workout.trainingStartedAt).getTime()) / 60000)) : 0;
    const cardio = isCardio(currentItem);
    const official = exercises.find(exercise => exercise.id === currentItem.exerciseId);
    const activeTimer = owner === currentItem ? timer : null;
    const goNext = () => {
      if (activeTimer?.kind === "work") {
        const entry = currentItem.entries.find(e => e.id === activeTimer.entryId);
        if (entry && !entry.completed) completeTrainingEntry(entry);
      } else if (nextSet >= 0) {
        setTimer(null);
        const target = document.querySelectorAll<HTMLElement>(".active-workout-main .set-editor__row")[nextSet];
        target?.scrollIntoView({ block: "center" });
        target?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
      }
    };
    return <><main className={`active-workout-page${cardio ? " cardio-page" : ""}${activeTimer ? " with-countdown" : ""}`}>
      <header className="active-workout-header">
        <button className="active-workout-back" onClick={() => setTrainingMode(false)}><ArrowLeft size={19} />動作庫</button>
        <strong>YOU LIAN</strong>
        <button className="active-workout-plan" onClick={() => setBasketOpen(true)}><ListChecks size={19} />完整課表</button>
      </header>
      {cardio ? <CardioTraining scope={storageScope} date={workout.workoutDate} items={workout.items} index={currentItemIndex} timer={activeTimer} onTimer={setTimer}
        onCommit={updateItems} onCheckout={onCheckout} onReplace={() => setReplacement(itemKey(currentItem))} /> : <>
        <section className="active-workout-main">
          <div className="active-workout-title">
            <div><span>{phaseLabels[currentItem.phase ?? "main"]}{currentItem.templateName && " · " + currentItem.templateName}</span>
              <h1>{currentItem.exerciseName}</h1></div>
            <strong>動作 {currentItemIndex + 1} / {workout.items.length}</strong>
          </div>
          <div className="active-context-actions">
            {official && <button onClick={() => setGuideId(currentItem.exerciseId)}><BookOpen size={17} />查看指引</button>}
            {nextSet >= 0 && <button onClick={() => setReplacement(itemKey(currentItem))}><ArrowRightLeft size={17} />替換動作</button>}
          </div>
          {currentItem.note && <p className="training-context-note">{currentItem.note}</p>}
          <WorkoutSetEditor scope={storageScope} onApply={entries => updateItems(workout.items.map(m => m === currentItem ? { ...m, entries } : m))} key={itemKey(currentItem)} item={currentItem} disabled={false} onChange={updateTrainingEntry} onComplete={completeTrainingEntry}
            onRemove={removeTrainingEntry} onTimer={entry => setTimer(startTimer(entry, "work", entry.durationSeconds!))} />
          {undo}
          <button className="add-set-button" disabled={currentItem.entries.length >= 20} onClick={() => updateItems(workout.items.map(item => item === currentItem
            ? { ...item, entries: [...item.entries, { ...item.entries.at(-1)!, id: crypto.randomUUID(), completed: false }] } : item))}><Plus size={18} />新增一組</button>
          <RestIntervalControl item={currentItem} recommendedSeconds={official?.recommendation.restSeconds ?? currentItem.restSeconds} disabled={false}
            onChange={(restSeconds) => updateItem(itemKey(currentItem), { restSeconds })} />
          <SessionNoteField item={currentItem} disabled={false} onChange={sessionNote => updateItem(itemKey(currentItem), { sessionNote })} />
          <section className="active-next"><span>下一個動作</span>{nextItem ? <button onClick={() => openTraining(itemKey(nextItem))}>
            <strong>{nextItem.exerciseName}</strong><small>{phaseLabels[nextItem.phase ?? "main"]} · {nextItem.entries.length} 組 · {describeSet(nextItem.entries[0], nextItem.exerciseId, nextItem.note, nextItem.exerciseName)}</small>
            <ChevronRight size={20} /></button> : <p>可從完整課表切換其他動作，或儲存已完成組數。</p>}</section>
        </section>
        <footer className="training-dock">
          {activeTimer && <RestTimer timer={activeTimer} label={restLabel} onChange={setTimer}
            onNext={activeTimer.kind === "work" || nextSet >= 0 ? goNext : undefined} nextLabel={activeTimer.kind === "work" ? "完成本組" : "下一組"} />}
          <div className="training-dock-row">
            <span><small>{elapsedMinutes ? `已練 ${elapsedMinutes} 分鐘` : "訓練中"}</small><strong>{completedSets} / {totalSets} 組</strong></span>
            {nextSet < 0 && nextItem && <button className="advance" onClick={() => openTraining(itemKey(nextItem))}>下一動作</button>}
            <button disabled={completedSets === 0} onClick={onCheckout}>儲存並打卡</button>
          </div>
        </footer>
      </>}
    </main>{overlays}</>;
  }

  return (
    <main className="guide-page">
      {notice && <p className="guide-inline-notice is-error" role="alert"><CircleAlert size={20} />{notice}<button onClick={() => setNotice("")}>關閉提示</button></p>}
      <aside className="guide-filters" aria-label="動作篩選">
        <section>
          <h2>部位</h2>
          <div className="filter-list">
            {bodyParts.map((option) => <button key={option} className={bodyPart === option ? "filter-button filter-button--active" : "filter-button"} onClick={() => setBodyPart(option)}>{option}</button>)}
          </div>
        </section>
        <section>
          <div className="equipment-filter-heading"><h2>器材</h2><span>看圖挑選</span></div>
          <div className="equipment-visual-grid">
            {equipmentOptions.map((option) => (
              <button key={option} className={equipment === option ? "equipment-card equipment-card--active" : "equipment-card"} onClick={() => setEquipment(option)}>
                <EquipmentIcon equipment={option} size={38} />
                <span>{option}</span>
                <small>{contextualEquipmentCounts.get(option)} 動作</small>
              </button>
            ))}
          </div>
        </section>
      </aside>

      <section className="exercise-browser">
        <div className="exercise-browser__heading"><div><span className="eyebrow">YOU LIAN / MOVE LIBRARY</span><h1>今天想練哪裡？</h1></div><button onClick={() => setLibraryOpen(true)}><LibraryBig size={18} />課表與進度{dataLoading ? <i /> : null}</button></div>
        <div className="library-quick-actions">
          <button className="custom-exercise-button" disabled={staleWorkout || dataLoading} onClick={() => setCustomOpen(true)}><Plus size={17} />自訂動作</button>
          <button disabled={staleWorkout || dataLoading} onClick={() => setAiOpen(true)}>請 AI 設計課表</button>
        </div>
        <label className="exercise-search"><Search size={19} /><input aria-label="搜尋動作、部位或器材" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜尋動作、部位或器材" /></label>
        <div className="movement-collections" aria-label="動作集合">{([['all', '全部動作'], ['favorites', '收藏動作'], ['recent', '最近查看']] as const).map(([id, label]) => <button key={id} aria-pressed={movementCollection === id} onClick={() => setMovementCollection(id)}>{label}</button>)}</div>
        <div className="mobile-filter-row" aria-label="行動版動作篩選">
          <select aria-label="部位" value={bodyPart} onChange={(event) => setBodyPart(event.target.value as "全部" | BodyPart)}>{bodyParts.map((option) => <option key={option}>{option}</option>)}</select>
          <button onClick={() => setEquipmentOpen(true)}><SlidersHorizontal size={16} />{equipment === "全部" ? "器材" : equipment}</button><span>{totalResults} 個動作</span>
        </div>
        <div className="compact-equipment-strip" aria-label="以器材篩選動作">
          {equipmentOptions.map((option) => (
            <button key={option} className={equipment === option ? "equipment-card equipment-card--active" : "equipment-card"} onClick={() => setEquipment(option)}>
              <EquipmentIcon equipment={option} size={34} />
              <span>{option}</span>
              <small>{contextualEquipmentCounts.get(option)}</small>
            </button>
          ))}
        </div>
        <span className="desktop-result-count">{totalResults} 個動作</span>
        <div className="exercise-list" ref={listRef} onScroll={event => { position.current.list = event.currentTarget.scrollTop; }} aria-live="polite">
          {filtered.length > 0 ? filtered.map((exercise) => {
            const inWorkout = workout.items.some((item) => item.exerciseId === exercise.id);
            return (
              <div key={exercise.id} className={selected?.id === exercise.id ? "exercise-list-row exercise-list-row--active" : "exercise-list-row"}>
                <button className="exercise-row-guide" aria-label={`查看${exercise.name}指引`} onClick={() => { rememberMovement(exercise.id); setSelectedId(exercise.id); detailRef.current?.scrollTo({ top: 0 }); if (window.matchMedia("(max-width: 760px)").matches) setGuideId(exercise.id); }}><span><strong>{exercise.name}</strong><small>{exercise.bodyParts.join(" · ")} / {exercise.equipment}</small></span></button>
                <button className="movement-favorite" aria-label={`收藏${exercise.name}`} aria-pressed={movementPreferences.favorites.includes(exercise.id)} onClick={() => updateMovementPreferences({ ...movementPreferences, favorites: movementPreferences.favorites.includes(exercise.id) ? movementPreferences.favorites.filter(id => id !== exercise.id) : [...movementPreferences.favorites, exercise.id] })}><Star size={17} fill={movementPreferences.favorites.includes(exercise.id) ? "currentColor" : "none"} /></button>
                <button className="exercise-row-add" aria-label={`${inWorkout ? "已加入" : "加入"}${exercise.name}`} disabled={inWorkout || staleWorkout} onClick={() => addExercise(exercise)}>{inWorkout ? <Check size={16} /> : <Plus size={16} />}{inWorkout ? "已加入" : "加入"}</button>
              </div>
            );
          }) : null}
          {!totalResults && <div className="exercise-list__empty"><p>{emptyMessage}</p><button onClick={clearFilters}>顯示全部動作</button></div>}
          {!!filteredCustom.length && <div className="custom-exercise-list"><span>自訂動作 · {filteredCustom.length}</span>
            {filteredCustom.map(item => {
              const favorite = movementPreferences.favorites.includes(item.id);
              const existing = workout.items.find(w => w.exerciseId === item.id);
              return <div className="custom-movement-row" key={item.id}>
                <button disabled={staleWorkout} onClick={() => {
                  rememberMovement(item.id);
                  if (!existing && !updateItems([...workout.items, { instanceId: crypto.randomUUID(), exerciseId: item.id, exerciseName: item.name,
                    bodyPart: item.bodyPart, tracking: item.tracking, restSeconds: item.restSeconds, custom: true,
                    entries: makeMovementEntries(storageScope, { id: item.id, name: item.name, tracking: item.tracking, sets: 1,
                      reps: item.tracking === "reps" ? 10 : null, durationSeconds: item.tracking === "time" ? 30 : null }, history) }])) return;
                  setBasketOpen(true);
                }}><strong>{item.name}</strong><small>{item.bodyPart} · {item.tracking === "time" ? "計時" : "次數"}</small>{existing ? <Check size={16} /> : <Plus size={16} />}</button>
                <button className="movement-favorite" aria-label={`收藏${item.name}`} aria-pressed={favorite}
                  onClick={() => updateMovementPreferences({ ...movementPreferences, favorites: favorite ? movementPreferences.favorites.filter(id => id !== item.id) : [...movementPreferences.favorites, item.id] })}>
                  <Star size={17} fill={favorite ? "currentColor" : "none"} />
                </button>
              </div>;
            })}
          </div>}
        </div>
      </section>

      {selected ? <article className="exercise-detail" ref={detailRef} onScroll={event => { position.current.detail = event.currentTarget.scrollTop; }} key={selected.id}>
        <header>
          <div><h2>{selected.name}</h2><p>{selected.bodyParts.join(" · ")} / {selected.equipment} / {selected.difficulty}</p></div>
          <span>{activeItem ? `${completedCount(activeItem)} / ${activeItem.entries.length} 組完成` : "尚未加入訓練"}</span>
        </header>
        <section className="movement-summary"><p>{selected.summary}</p><ul>{selected.cues.slice(0, 3).map(cue => <li key={cue}>{cue}</li>)}</ul><button className="primary-button" disabled={staleWorkout} onClick={() => { if (activeItem) openTraining(itemKey(activeItem)); else addExercise(selected); }}>{activeItem ? "前往訓練" : "加入今日課表"}</button></section>

        <ExerciseDiagram exercise={selected} />
        <EquipmentGuidance exercise={selected} />

        <section className="exercise-video" aria-label={`${selected.name} 示範影片`}>
          {videoNeedsReview(selected) ? <p className="video-review-notice">示範影片暫無提供，請先參考動作步驟與教學來源。</p> : <div className={videoFrameClass(selected)}>
            {videoActive ? <iframe
                key={selected.video.embedUrl}
                src={`${selected.video.embedUrl}${selected.video.embedUrl.includes("?") ? "&" : "?"}autoplay=1`}
                title={`${selected.name}｜${selected.video.title}`}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              /> : <button className="exercise-video__poster" onClick={() => setVideoActive(true)} aria-label={`播放 ${selected.name} 示範影片`}>
                {youtubeThumbnail(selected.video.embedUrl) ? <img src={youtubeThumbnail(selected.video.embedUrl) ?? ""} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} /> : null}
                <span><Play size={26} fill="currentColor" />播放示範</span>
              </button>}
          </div>}
          {!videoNeedsReview(selected) ? <div className="exercise-video__credit">
            <span><strong>{selected.video.language}示範</strong>{selected.video.title} · {selected.video.channel}</span>
            <a href={selected.video.watchUrl} target="_blank" rel="noreferrer">開啟原始影片<ExternalLink size={14} /></a>
          </div> : null}
        </section>

        <div className="exercise-copy-grid">
          <section><h3>教學</h3><ol>{selected.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ol></section>
          <section><h3>動作重點</h3><ul>{selected.cues.map((cue) => <li key={cue}><Check size={16} />{cue}</li>)}</ul></section>
          <section className="recommendation"><h3>單獨練習參考</h3><p><strong>{selected.recommendation.sets} 組</strong> × <strong>{selected.tracking === "time" ? `${selected.recommendation.durationSeconds} 秒` : `${selected.recommendation.reps} 次`}</strong></p><p>組間休息 {selected.recommendation.restSeconds} 秒</p><small>{selected.recommendation.load}</small><p>課表會依用途安排不同份量；本次以「今日課表」的組數、次數與時間為準，可按身體狀態減量。</p></section>
          {suggestion ? <section className="progress-suggestion"><h3>依你的紀錄</h3><strong>{suggestion.title}</strong><p>{suggestion.detail}</p><small>{suggestion.meta}</small></section> : null}
        </div>

        <section className="set-logger">
          <div className="set-logger__title"><h3>逐組紀錄</h3>{!activeItem ? <button onClick={startExercise}><Plus size={18} />開始記錄</button> : null}</div>
          {activeItem ? (
            <>
              <p className="training-context-note">{phaseLabels[activeItem.phase ?? "main"]}{activeItem.note ? ` · ${activeItem.note}` : ""}。同名動作有多個階段時，請由「今日課表」切換。</p>
              <SessionNoteField item={activeItem} disabled={staleWorkout} onChange={(sessionNote) => updateItem(itemKey(activeItem), { sessionNote })} />
              <WorkoutSetEditor scope={storageScope} onApply={entries => updateItems(workout.items.map(m => m === activeItem ? { ...m, entries } : m))} key={itemKey(activeItem)} item={activeItem} disabled={staleWorkout} onChange={updateEntry} onComplete={completeEntry} onRemove={removeEntry} onTimer={entry => setTimer(startTimer(entry, "work", entry.durationSeconds!))} />
              <button className="add-set-button" disabled={staleWorkout || activeItem.entries.length >= 20} onClick={addSet}><Plus size={19} />新增一組</button>
              <RestIntervalControl item={activeItem} recommendedSeconds={selected.recommendation.restSeconds} disabled={staleWorkout} onChange={(restSeconds) => updateItem(itemKey(activeItem), { restSeconds })} />
            </>
          ) : <p className="set-logger__empty">按「開始記錄」建立第一組；完成一組後會自動開始休息倒數。</p>}
        </section>


        <div className="exercise-source">
          <span>內容為中文摘要，器材依場館機型調整；請以原始資料為準。</span>
          <div>
            {!videoNeedsReview(selected) ? <a href={selected.video.watchUrl} target="_blank" rel="noreferrer">影片：{selected.video.channel}<ExternalLink size={14} /></a> : null}
            <a href={selected.sourceUrl} target="_blank" rel="noreferrer">文字：{selected.sourceLabel}<ExternalLink size={14} /></a>
          </div>
        </div>
        <p className="safety-note"><CircleAlert size={18} />疼痛或不適請停止，必要時諮詢專業人員。</p>
      </article> : <article className="exercise-detail exercise-detail--empty">
        <Search size={28} />
        <h2>{filteredCustom.length ? "找到自訂動作" : "動作指引"}</h2>
        <p>{filteredCustom.length ? "點選左側自訂動作，加入或查看今日課表。" : emptyMessage}</p>
      </article>}

      {workout.items.length > 0 && <div className="guide-dock">
        {owner && timer && !staleWorkout && <RestTimer timer={timer} label={restLabel} onChange={setTimer}
          onNext={() => { setTimer(null); openTraining(itemKey(owner)); }} nextLabel="回到訓練" />}
        <div>
          <button onClick={() => setBasketOpen(true)} aria-label={`今日課表 · ${workout.items.length}`}>
            <ListChecks size={20} /><span>今日課表 · {workout.items.length}<small role="status">{addedName ? <><Check size={14} />已加入 {addedName}</> : `${completedSets} / ${totalSets} ${isCardioSequence(workout.items) ? "段" : "組"}完成`}</small></span>
          </button>
          <button className="guide-start" onClick={() => staleWorkout ? onStale() : completedSets === totalSets ? onCheckout() : openTraining(itemKey(resumeItem))}>
            <PlayCircle size={19} />{staleWorkout ? "處理跨日訓練" : completedSets === totalSets ? "儲存並打卡" : completedSets || workout.trainingStartedAt ? "繼續訓練" : "開始訓練"}
          </button>
        </div>
      </div>}
      {undo}
      {overlays}
      {equipmentOpen ? <TrainingSheet title="選擇器材" onClose={() => setEquipmentOpen(false)}><div className="training-sheet__body equipment-sheet-grid">{equipmentOptions.map(option => <button key={option} aria-pressed={equipment === option} onClick={() => { setEquipment(option); setEquipmentOpen(false); }}><EquipmentIcon equipment={option} size={28} /><span>{option}</span><small>{contextualEquipmentCounts.get(option)} 動作</small></button>)}</div></TrainingSheet> : null}
      {libraryOpen ? <TrainingLibraryDialog initialCustom={libraryLaunch === "custom"} initialWeek={libraryLaunch === "library"} initialCategory={category} loading={dataLoading} failed={dataError} stale={staleWorkout} customs={customExercises} onSave={onSaveTemplate} storageScope={storageScope} templates={allTemplates} history={history} overview={overview} workout={workout} onApply={applyTemplate} onDelete={onDeleteTemplate} onClose={closeLibrary} /> : null}
      {customOpen ? <TrainingSheet title="建立自訂動作" onClose={() => { if (!customBusy) setCustomOpen(false); }}>
        <form className="custom-exercise-dialog" onSubmit={(event) => { event.preventDefault(); void createCustomExercise(); }}>
          <label><span>動作名稱</span><input autoFocus required disabled={customBusy} value={customName} maxLength={50} onChange={(event) => setCustomName(event.target.value)} placeholder="例如：農夫走路" /></label>
          <div><label><span>主要部位</span><select disabled={customBusy} value={customBodyPart} onChange={(event) => setCustomBodyPart(event.target.value as BodyPart)}>{bodyParts.filter((item): item is BodyPart => item !== "全部").map((item) => <option key={item}>{item}</option>)}</select></label><label><span>紀錄方式</span><select disabled={customBusy} value={customTracking} onChange={(event) => { setCustomTracking(event.target.value as "reps" | "time"); setCustomMode(""); }}><option value="reps">次數</option><option value="time">時間</option></select></label></div>
          <label><span>器材記錄類型</span><select disabled={customBusy} value={customMode} onChange={e => setCustomMode(e.target.value as Recording | "")}>
            <option value="">依動作判斷</option>
            {recordingOptions(customTracking === "time").map(key => <option value={key} key={key}>{recordingNames[key]}</option>)}
          </select></label>
          <p>{storageScope === 'guest' ? '訪客自訂動作保存在這個瀏覽器。' : '自訂動作由伺服器成員共用，可直接選用已有項目。'}</p>
          {customName.trim() ? <ul>{customExercises.filter(item => item.name.includes(customName.trim())).slice(0, 5).map(item => <li key={item.id}>{item.name} · {item.bodyPart} · {item.tracking === 'time' ? '計時' : '次數'}（已有項目）</li>)}</ul> : null}
          {customError ? <p role="alert">{customError}</p> : null}
          <button className="primary-button" disabled={!customName.trim() || customBusy || staleWorkout}>{customBusy ? "儲存中…" : "加入今日訓練"}</button>
        </form>
      </TrainingSheet> : null}
    </main>
  );
}
