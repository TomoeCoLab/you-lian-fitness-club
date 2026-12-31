import { volumeSummary } from "../src/lib/trainingStats";
import { describeExercise, describeSet } from "../src/lib/recordDisplay";
import { durationLabel, treadmillSummary } from "../src/lib/cardio";
import type { CheckinRecord, Exercise } from "./types";

const modeLabels = {
  quick: "快速打卡",
  standard: "一般紀錄",
  detailed: "完整訓練",
} as const;

function escapeMarkdown(value: string): string {
  return value.replace(/[\\`*_{}\[\]()#+\-.!|>~]/gu, "\\$&");
}

const completed = (exercise: Exercise) => exercise.entries?.filter(e => e.completed) ?? [];
const timed = (exercise: Exercise) => completed(exercise).some(e => e.durationSeconds != null);

// Only render explicitly shareable numeric details. Neither plan nor session notes are forwarded.
export function exerciseLines(exercises: Exercise[]) {
  const lines: string[] = [];
  for (let i = 0; i < exercises.length; i++) {
    const exercise = exercises[i];
    const title = "• " + escapeMarkdown(exercise.name.replace(/[\r\n]/g, " "));
    const details = (movement: Exercise) => completed(movement).map(set =>
      describeSet(set, movement.exerciseId, movement.note, movement.name));
    if (!timed(exercise)) {
      const sets = details(exercise);
      if (!sets.length) lines.push(title + " — " + describeExercise(exercise));
      else {
        let line = title + " — ";
        for (const set of sets) {
          if (line.length + set.length > 990) { lines.push(line); line = title + "（續） — "; }
          line += (line.endsWith(" — ") ? "" : " / ") + set;
        }
        lines.push(line);
      }
      continue;
    }
    const group = [exercise];
    while (i + 1 < exercises.length && timed(exercises[i + 1]) && exercise.exerciseId === exercises[i + 1].exerciseId &&
      exercise.name === exercises[i + 1].name) group.push(exercises[++i]);
    const sets = group.flatMap(details);
    const seconds = group.flatMap(completed).reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0);
    lines.push(title + " — " + sets.length + " 段 · " + durationLabel(seconds));
    sets.forEach((set, index) => lines.push("第 " + (index + 1) + " 段  " + set));
    const estimate = treadmillSummary(group);
    if (estimate) lines.push(estimate);
  }
  const volume = volumeSummary(exercises);
  if (volume) lines.push(volume);
  return lines;
}

export function checkinMessage(checkin: CheckinRecord) {
  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: "打卡模式", value: modeLabels[checkin.mode], inline: true },
  ];
  if (checkin.workoutType) fields.push({ name: "訓練內容", value: escapeMarkdown(checkin.workoutType), inline: true });
  if (checkin.durationMinutes) fields.push({ name: "訓練時長", value: checkin.durationMinutes + " 分鐘", inline: true });
  const embed = {
    author: { name: checkin.user.displayName, icon_url: checkin.user.avatarUrl ?? undefined },
    title: "🏋️ " + checkin.user.displayName + " 今天有練",
    description: checkin.note ? escapeMarkdown(checkin.note) : checkin.date + " 完成訓練打卡。",
    color: 1414215,
    fields,
    timestamp: new Date().toISOString(),
    footer: { text: "YOU LIAN · 私人健身打卡" },
  };
  const lines = exerciseLines(checkin.exercises);
  const chunks: string[] = [];
  for (const line of lines) {
    const last = chunks.at(-1);
    if (last && last.length + line.length < 1024) chunks[chunks.length - 1] += "\n" + line;
    else chunks.push(line);
  }
  const headerLength = embed.author.name.length + embed.title.length + embed.footer.text.length + embed.description.length +
    fields.reduce((n, field) => n + field.name.length + field.value.length, 0);
  const overflow = fields.length + chunks.length > 25 || chunks.some(chunk => chunk.length > 1024) ||
    headerLength + chunks.reduce((n, chunk) => n + 12 + chunk.length, 0) > 6000;
  if (overflow) fields.push({ name: "動作紀錄", value: "共 " + checkin.exercises.length + " 個動作，完整逐組紀錄見附件。" });
  else chunks.forEach((value, i) => fields.push({ name: i ? "動作紀錄（續）" : "動作紀錄", value }));
  return {
    payload: { username: "有練 · YOU LIAN", allowed_mentions: { parse: [] }, embeds: [embed] },
    attachment: overflow ? lines.join("\n") : null,
  };
}

export async function sendCheckinWebhook(env: Env, checkin: CheckinRecord): Promise<void> {
  if (!env.DISCORD_WEBHOOK_URL) return;
  const { payload, attachment } = checkinMessage(checkin);
  const json = JSON.stringify(payload);
  const form = attachment ? new FormData() : null;
  if (form && attachment) {
    form.append("payload_json", json);
    form.append("files[0]", new Blob([attachment], { type: "text/plain;charset=utf-8" }), "you-lian-" + checkin.date + ".txt");
  }
  const response = await fetch(env.DISCORD_WEBHOOK_URL, {
    signal: AbortSignal.timeout(10000),
    method: "POST",
    headers: form ? undefined : { "Content-Type": "application/json" },
    body: form ?? json,
  });
  if (!response.ok) throw new Error("Discord webhook returned " + response.status);
}
