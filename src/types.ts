export type CheckinMode = "quick" | "standard" | "detailed";

export type User = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  demo: boolean;
};

export type Exercise = {
  phase?: "warmup" | "main" | "cooldown";
  note?: string;
  sessionNote?: string;
  exerciseId?: string;
  name: string;
  sets: number;
  weight: number | null;
  reps: number;
  entries?: ExerciseSetEntry[];
};

export type CardioMetrics = {
  inclinePercent?: number;
  inclineLevel?: number;
  speedKmh?: number;
  speedMph?: number;
  level?: number;
  rpm?: number;
  watts?: number;
  distanceMeters?: number;
  stepsPerMinute?: number;
  strokesPerMinute?: number;
  metricsSource?: "manual";
};
export type StrengthRecording = "weight" | "bodyweight" | "assisted" | "added" | "level" | "assistedLevel";
export type TimedRecording = "time" | "loadedTime" | "treadmill" | "bike" | "elliptical" | "stairs" | "rower" | "distance";
export type Recording = StrengthRecording | TimedRecording;
export type WeightUnit = "kg" | "lb";
export type LoadBasis = "total" | "perHand" | "single" | "eachSide" | "left" | "right" | "split";
export type EquipmentSettings = {
  recording?: Recording;
  unit?: WeightUnit;
  basis?: LoadBasis;
  machineId?: string;
};
export type SetDose = CardioMetrics & EquipmentSettings & {
  rightWeight?: number | null;
  rightReps?: number | null;
  weight: number | null;
  reps: number | null;
  durationSeconds: number | null;
};

export type ExerciseSetEntry = SetDose & {
  id: string;
  completed: boolean;
  /** Only in a running draft. durationSeconds stays the original prescription. */
  actualSeconds?: number;
  /** On a saved, shortened interval, durationSeconds is the actual work. */
  plannedSeconds?: number;
};

export type BodyPart = "胸" | "背" | "腿" | "肩" | "手臂" | "核心";
export type Equipment =
  | "徒手"
  | "啞鈴"
  | "槓鈴"
  | "曲槓"
  | "地雷管"
  | "單槓"
  | "胸靠划船機"
  | "牧師椅彎舉機"
  | "壺鈴"
  | "彈力帶"
  | "史密斯機"
  | "滑輪機"
  | "胸推機"
  | "蝴蝶機"
  | "高位下拉機"
  | "坐姿划船機"
  | "肩推機"
  | "腿推機"
  | "腿屈伸機"
  | "腿彎舉機"
  | "輔助引體機"
  | "臀推機"
  | "哈克深蹲機"
  | "小腿訓練機"
  | "大腿內收機"
  | "大腿外展機"
  | "羅馬椅"
  | "瑜珈墊";

export type ReactionKind = "strong" | "fire" | "clap";

export type ReactionSummary = {
  counts: Record<ReactionKind, number>;
  mine: ReactionKind | null;
};

export type GuideVideo = {
  embedUrl: string;
  watchUrl: string;
  title: string;
  channel: string;
  language: "中文" | "英文" | "其他語言";
  note?: string;
};

export type GuideExercise = {
  id: string;
  name: string;
  bodyParts: BodyPart[];
  equipment: Equipment;
  difficulty: "入門" | "進階";
  tracking: "reps" | "time";
  summary: string;
  instructions: string[];
  cues: string[];
  recommendation: {
    sets: number;
    reps: number | null;
    durationSeconds: number | null;
    restSeconds: number;
    load: string;
  };
  video: GuideVideo;
  sourceUrl: string;
  sourceLabel: string;
};

export type WorkoutItem = {
  instanceId?: string;
  phase?: "warmup" | "main" | "cooldown";
  note?: string;
  sessionNote?: string;
  templateName?: string;
  templateId?: string;
  exerciseId: string;
  exerciseName: string;
  bodyPart: BodyPart;
  tracking: "reps" | "time";
  restSeconds: number;
  entries: ExerciseSetEntry[];
  custom?: boolean;
};

export type CustomExercise = {
  recording?: Recording;
  id: string;
  name: string;
  bodyPart: BodyPart;
  tracking: "reps" | "time";
  restSeconds: number;
  createdAt: string;
};

export type WorkoutDraft = {
  activeItemKey?: string;
  checkoutRequestId?: string;
  trainingStartedAt?: string | null;
  workoutDate: string;
  startedAt: string;
  updatedAt: string;
  items: WorkoutItem[];
};

export type ProgressOverview = { records?: import("./lib/trainingStats").PersonalRecords; recent?: import("./lib/fourWeeks").FourWeeks; sessionCount: number; trainingDays: number; totalSets: number; totalMinutes: number; favorite: string };

export type WorkoutTemplateItem = {
  phase?: "warmup" | "main" | "cooldown";
  entries?: SetDose[];
  note?: string;
  exerciseId: string;
  exerciseName: string;
  bodyPart: BodyPart;
  tracking: "reps" | "time";
  restSeconds: number;
  sets: number;
  weight: number | null;
  reps: number | null;
  durationSeconds: number | null;
};

export type WorkoutTemplate = {
  id: string;
  name: string;
  items: WorkoutTemplateItem[];
  builtIn?: boolean;
  kind?: "main" | "warmup" | "cooldown";
  category?: "居家肌力" | "核心活動" | "舒緩伸展" | "健身房";
  description?: string;
  equipmentNote?: string;
  durationLabel?: string;
  guidance?: string[];
  companionIds?: string[];
  createdAt: string;
  updatedAt: string;
};

export type Checkin = {
  id: string;
  date: string;
  mode: CheckinMode;
  workoutType: string | null;
  durationMinutes: number | null;
  note: string | null;
  exercises: Exercise[];
  photoUrl: string | null;
  user: Omit<User, "demo">;
  createdAt: string;
  updatedAt: string;
  reactions: ReactionSummary;
};

export type CheckinDraft = {
  submissionId?: string;
  date: string;
  mode: CheckinMode;
  workoutType: string | null;
  durationMinutes: number | null;
  note: string | null;
  exercises: Exercise[];
};

export type AppConfig = {
  configured: boolean;
  demo: boolean;
  guildId: string;
  channelId: string;
};

export type SaveTemplate = (name: string, items: WorkoutTemplateItem[], original?: WorkoutTemplate) => Promise<WorkoutTemplate>;
