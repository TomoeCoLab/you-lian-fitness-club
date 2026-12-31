import { expect, test, type Locator, type Page } from "@playwright/test";
import { todayKey } from "../../src/lib/date";
import type { WorkoutDraft, WorkoutTemplate } from "../../src/types";

const workoutKey = "you-lian:active-workout:v1:guest";
const templatesKey = "you-lian:guest-templates:v1";
const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const loadWorkout = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null") as WorkoutDraft | null, workoutKey);
const loadTemplates = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "[]") as WorkoutTemplate[], templatesKey);
const exercise = { name: "跑步機", bodyPart: "腿", tracking: "time" };
const slopes = [2, 5, 8, 10, 7, 0];
const intervals = {
  format: "you-lian-workout", version: 1, name: "穩定減脂｜35分鐘漸進爬坡10%",
  items: slopes.map((slope, i) => ({
    custom: exercise, phase: i === 0 ? "warmup" : i === 5 ? "cooldown" : "main", restSeconds: 0,
    note: `坡度${slope}%，速度${i === 5 ? "3.5" : "4.0"} km/h。${i === 3 ? "若需扶手借力，降至8%。" : "維持自然步幅。"}`,
    sets: [{ durationSeconds: i === 3 ? 600 : 300, weight: null }],
  })),
};

async function guest(page: Page, width = 390, height = 844) {
  await page.setViewportSize({ width, height });
  await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await button(page, "以訪客模式使用").click();
  await expect(page.locator(".today-training")).toBeVisible();
}

async function preview(page: Page, plan: object) {
  await page.getByRole("button", { name: "新增", exact: true }).click();
  await button(page, "請 AI 設計課表").click();
  const dialog = page.locator(".ai-workout-sheet");
  await dialog.getByLabel("課表 JSON").fill(JSON.stringify(plan));
  await button(dialog, "預覽課表").click();
  await expect(dialog.getByRole("region", { name: "匯入課表預覽" })).toBeVisible();
  return dialog;
}

test("AI preview keeps errors above the footer, saves the six intervals without starting and resumes after reload", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T02:00:00Z") });
  await guest(page);
  await button(page, "健身指引").click();
  await page.getByRole("button", { name: "新增", exact: true }).click();
  await button(page, "請 AI 設計課表").click();
  const dialog = page.locator(".ai-workout-sheet");
  await button(dialog, "已有 JSON？直接貼上課表").click();
  await dialog.getByLabel("課表 JSON").fill("{");
  await button(dialog, "預覽課表").click();
  const error = dialog.getByRole("alert");
  await expect(error).toBeInViewport({ ratio: 1 });
  expect(await error.evaluate(e => e.getBoundingClientRect().bottom <= document.querySelector(".ai-workout-sheet footer")!.getBoundingClientRect().top)).toBe(true);
  await dialog.getByLabel("課表 JSON").fill(JSON.stringify(intervals));
  await button(dialog, "預覽課表").click();
  await expect(dialog.getByRole("heading", { name: intervals.name })).toBeInViewport({ ratio: 1 });
  await expect(dialog.locator(".ai-result")).toContainText("跑步機 · 6 段 · 35 分鐘");
  await button(dialog, "另存自訂課表").click();
  await expect(dialog).toHaveCount(0);
  // Closing this sheet also pops its history entry. Wait for that navigation before reloading.
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.youLianOverlay))).toBe(false);
  expect((await loadWorkout(page))?.items ?? []).toHaveLength(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "課表與進度").click();
  await button(page, "自訂課表").click();
  const template = page.locator(".template-card").first();
  await expect(template).toContainText("跑步機 · 6 段 · 35 分鐘");
  await button(template, "查看課表").click();
  await expect(template.locator(".template-dose")).toHaveCount(6);
  await expect(template.locator(".apply-count")).toContainText("新增 6 · 略過 0");
  await expect(button(template, "加入今日課表")).toBeInViewport();
  await button(template, "加入今日課表").click();
  const plan = page.locator(".workout-plan-sheet");
  await expect(plan.locator(".plan-exercise")).toHaveCount(6);
  const summaries = plan.locator(".plan-exercise__title p");
  for (const [i, slope] of slopes.entries()) {
    await expect(summaries.nth(i)).toBeVisible();
    await expect(summaries.nth(i)).toContainText(i === 3 ? "10 分鐘" : "5 分鐘");
    await expect(summaries.nth(i)).toContainText("坡度 " + slope + "%");
    await expect(summaries.nth(i)).toContainText(i === 5 ? "速度 3.5 km/h" : "速度 4.0 km/h");
  }
  await button(plan, "開始訓練").click();
  expect((await loadWorkout(page))?.items.every(m => m.entries[0].speedKmh == null)).toBe(true);
  await button(page, "採用各段備註設定").click();
  const state = (await loadWorkout(page))!;
  expect(state.items.map(m => m.entries[0].durationSeconds)).toEqual([300, 300, 300, 600, 300, 300]);
  expect(state.items.map(m => m.entries[0].inclinePercent)).toEqual(slopes);
  expect(state.items.map(m => m.note)).toEqual(intervals.items.map(m => m.note));
  expect((await loadTemplates(page))[0].items[0].entries![0].speedKmh).toBeUndefined();
  await button(page, "開始第 1 段").click();
  await page.evaluate(() => window.scrollTo(0, 1000));
  await page.clock.fastForward(300100);
  await expect(button(page, "開始第 2 段")).toHaveCount(0);
  await expect(page.locator(".interval-title")).toContainText("第 2 / 6 段");
  await expect(page.locator(".interval-title")).toBeInViewport();
  await expect(page.locator(".interval-numbers")).toContainText("5 %");
  await expect(page.locator(".interval-next")).toContainText("坡度 8%");
  await expect(page.locator(".training-countdown")).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveText("05:00");
  await page.clock.fastForward(1500);
  await button(page, "暫停").click();
  const remaining = await page.getByRole("timer").textContent();
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "日曆").click();
  await expect(page.locator(".today-training")).toContainText("已完成 1 / 6 段 · 從第 2 段開始");
  await button(page, "繼續訓練").click();
  await expect(page.locator(".interval-title")).toContainText("第 2 / 6 段");
  await expect(page.getByRole("timer")).toHaveText(remaining!);
  await button(page, "繼續").click();
  for (let i = 2; i <= 6; i++) {
    await expect(page.locator(".interval-title")).toContainText("第 " + i + " / 6 段");
    await page.clock.fastForward(i === 4 ? 600000 : 300000);
    if (i === 6) await expect(page.locator(".interval-estimate")).toContainText("估算 2.29 km · 爬升 140 m · 配速 15:16 /km");
  }
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".exercise-entry-card")).toHaveCount(6);
  const minutes = page.locator(".field--duration input");
  await minutes.fill("1");
  await button(page, "帶入 35 分鐘").click();
  await expect(minutes).toHaveValue("35");
  await expect(page.locator(".exercise-entry-card").last()).toContainText("速度 3.5 km/h");
  await button(page, "完成打卡").click();
  await expect(page.locator(".checkin-drawer")).toHaveCount(0);
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  await expect(page.locator(".report-movement table")).toContainText("35 分鐘");
  await expect(page.locator(".report-movement table")).not.toContainText("最高負重");
  await expect(page.locator(".report-total")).toContainText("1 天");
  await button(page, "完成組數").click();
  await expect(page.locator(".report-total")).toContainText("6 組");
  await button(page, "關閉我的訓練進度").click();
  await button(page, "日曆").click();
  await expect(page.locator(".today-context")).toContainText("最近使用");
  expect(await loadWorkout(page)).toBeNull();
});

test("copy, edit one stage, apply twice, protect completed sets and start a scheduled plan explicitly", async ({ page }) => {
  await guest(page);
  await button(page, "健身指引").click();
  const ai = await preview(page, intervals);
  await button(ai, "另存自訂課表").click();
  await button(page, "課表與進度").click();
  await button(page, "自訂課表").click();
  await button(page, "查看課表").click();
  await button(page, "複製").click();
  const editor = page.locator(".template-editor");
  await editor.getByLabel("編輯課表名稱").fill("輕鬆版");
  await button(editor, "儲存副本").click();
  await expect(editor).toHaveCount(0);
  const copy = page.locator(".template-card").filter({ hasText: "輕鬆版" });
  await button(copy, "編輯").click();
  await editor.getByLabel("編輯課表名稱").fill("週末散步");
  const second = editor.locator("details").nth(1);
  await second.locator("summary").click();
  await button(second, "從說明帶入坡度與速度").click();
  await second.getByLabel("時間（秒）").fill("180");
  await second.getByLabel("坡度（%）").fill("3.5");
  await button(editor, "儲存變更").click();
  await expect(editor).toHaveCount(0);
  const [edited, original] = await loadTemplates(page);
  expect(edited.name).toBe("週末散步");
  expect(edited.items[1].entries?.[0]).toMatchObject({ durationSeconds: 180, inclinePercent: 3.5, speedKmh: 4 });
  expect(edited.items[2]).toEqual(original.items[2]);
  expect(original.name).toBe(intervals.name);
  expect(original.items[1].entries?.[0].durationSeconds).toBe(300);
  await button(page, "關閉課表與進度").click();
  await button(page, "日曆").click();
  await button(page, "今天想怎麼練？").click();
  await button(page, "安排這一週").click();
  const days = page.locator(".weekly-plan > div select");
  await expect(days.first()).toBeVisible();
  const day = (new Date(todayKey()).getUTCDay() + 6) % 7;
  await days.nth(day).selectOption(edited.id);
  await button(page, "關閉課表與進度").click();
  await button(page, "日曆").click();
  await expect(page.locator(".today-training")).toContainText("今天的安排");
  await expect(page.locator(".today-training")).toContainText(edited.name);
  expect((await loadWorkout(page))?.items ?? []).toHaveLength(0);
  await button(page, "開始訓練").click();
  await button(page, "開始第 1 段").click();
  await button(page, "下一段").click();
  await button(page, "確認提早結束").click();
  await button(page, "動作庫").click();
  await button(page, "今日課表 · 6").click();
  const third = page.locator(".workout-plan-sheet .plan-exercise").nth(2);
  await third.locator(".plan-details-trigger").click();
  await button(third, "移除跑步機").click();
  await button(page, "關閉今日課表").click();
  await button(page, "課表與進度").click();
  await button(page, "自訂課表").click();
  const editedCard = page.locator(".template-card").filter({ hasText: edited.name });
  await button(editedCard, "查看課表").click();
  await expect(editedCard.locator(".apply-count")).toContainText("新增 1 · 略過 5");
  await button(editedCard, "加入今日課表").click();
  const state = (await loadWorkout(page))!;
  expect(state.items[0].entries[0].completed).toBe(true);
  expect(state.items.map(m => m.note)).toEqual(intervals.items.map(m => m.note));
  expect(state.items[1].entries[0].inclinePercent).toBe(3.5);
});

test("fixed timer changes only this rest and the actual mixed loads agree in checkout, history and the report", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T02:00:00Z") });
  await guest(page, 360, 740);
  await button(page, "健身指引").click();
  await page.getByPlaceholder("搜尋動作、部位或器材").fill("啞鈴胸推");
  await button(page, "加入啞鈴胸推").click();
  await button(page, "開始訓練").click();
  await page.locator(".workout-settings > summary").click();
  await page.getByLabel("組間休息秒數").fill("10");
  await page.getByLabel("第 1 組重量").fill("12.5");
  await page.getByLabel("第 1 組次數").fill("8");
  await button(page, "完成第 1 組").click();
  const timer = page.locator(".training-countdown");
  await expect(timer).toBeInViewport({ ratio: 1 });
  await expect(timer).toContainText("啞鈴胸推 · 第 1 組");
  await button(timer, "暫停計時").click();
  const current = Number((await timer.getByRole("timer").textContent())!.split(":")[1]);
  await button(timer, "這次再休 15 秒").click();
  await expect(timer.getByRole("timer")).toHaveText(`00:${current + 15}`);
  await page.clock.fastForward(30000);
  await expect(timer.getByRole("timer")).toHaveText(`00:${current + 15}`);
  await expect(page.getByLabel("組間休息秒數")).toHaveValue("10");
  await button(timer, "繼續計時").click();
  await page.clock.fastForward(26000);
  await expect(button(timer, "繼續計時")).toHaveCount(0);
  await button(timer, "下一組").click();
  await expect(page.getByLabel("第 2 組重量")).toBeFocused();
  await page.getByLabel("第 2 組次數").fill("10");
  await button(page, "完成第 2 組").click();
  await button(page, "儲存並打卡").click();
  const checkout = page.locator(".exercise-row__entries");
  await expect(checkout).toContainText("2 組 · 共 18 次");
  await expect(checkout).toContainText("12.5 kg × 8 次");
  await expect(checkout).toContainText("重量未填 × 10 次");
  await button(page, "完成打卡").click();
  await expect(page.locator(".checkin-drawer")).toHaveCount(0);
  if (await page.locator(".active-workout-page").count()) await button(page, "動作庫").click();
  await button(page, "日曆").click();
  await button(page, "查看 訪客 的 1 場訓練").click();
  const record = page.locator(".session-exercise");
  await expect(record).toContainText("2 組 · 共 18 次");
  await expect(record).toContainText("12.5 kg × 8 次");
  await expect(record).toContainText("重量未填 × 10 次");
  await button(page.locator(".activity-detail"), "關閉").click();
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  await expect(page.locator(".report-movement table")).toContainText("12.5 kg × 8");
});

test("substitution requires a fresh load decision and keeps only the remaining sets in place", async ({ page }) => {
  await guest(page, 1366, 900);
  await button(page, "健身指引").click();
  await button(page, "加入啞鈴胸推").click();
  await button(page, "加入椅子坐站").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("第 1 組重量").fill("17.5");
  await button(page, "完成第 1 組").click();
  await button(page, "替換動作").click();
  const dialog = page.locator(".replace-sheet");
  await dialog.getByLabel("可用器材").selectOption("胸推機");
  await dialog.locator(".replace-option").filter({ hasText: "器械胸推" }).click();
  await expect(button(dialog, "確認替換")).toBeDisabled();
  await expect(dialog.getByLabel("替換動作重量")).toHaveValue("");
  await dialog.getByLabel("替換動作重量").fill("20");
  await button(dialog, "確認替換").click();
  await expect(page.locator(".active-workout-title h1")).toHaveText("器械胸推");
  await expect(page.locator(".training-countdown")).toHaveCount(0);
  const draft = (await loadWorkout(page))!;
  expect(draft.items.map(i => i.exerciseName)).toEqual(["啞鈴胸推", "器械胸推", "椅子坐站"]);
  expect(draft.items[0].entries.length).toBe(1);
  expect(draft.items[0].entries[0]).toMatchObject({ weight: 17.5, completed: true });
  expect(draft.items[1].entries.every(e => e.weight === 20 && !e.completed)).toBe(true);
});

test("resume preserves the paused rest after a movement, partial checkout restarts only the remaining work", async ({ page }) => {
  await guest(page, 390, 844);
  await button(page, "健身指引").click();
  const dialog = await preview(page, {
    format: "you-lian-workout", version: 1, name: "暫停與恢復",
    items: ["dumbbell-chest-press", "chair-sit-to-stand"].map(exerciseId =>
      ({ exerciseId, phase: "main", restSeconds: 90, sets: [{ reps: 8, weight: null }] })),
  });
  await button(dialog, "加入今日課表").click();
  await button(page.locator(".workout-plan-sheet"), "開始訓練").click();
  await button(page, "完成第 1 組").click();
  await button(page, "暫停計時").click();
  const timer = page.locator(".training-countdown");
  const remaining = await timer.getByRole("timer").textContent();
  await button(page, "動作庫").click();
  await button(page, "日曆").click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "繼續訓練").click();
  await expect(timer).toContainText("啞鈴胸推 · 第 1 組");
  await expect(timer.getByRole("timer")).toHaveText(remaining!);
  await expect(button(timer, "繼續計時")).toBeVisible();
  await button(page, "儲存並打卡").click();
  await button(page, "完成打卡").click();
  await expect(page.locator(".active-workout-page")).toHaveCount(0);
  await expect(timer).toHaveCount(0);
  await expect.poll(async () => (await loadWorkout(page))?.items.length).toBe(1);
  expect((await loadWorkout(page))?.trainingStartedAt).toBeNull();
  await button(page, "開始訓練").click();
  await expect(page.locator(".active-workout-title h1")).toHaveText("椅子坐站");
  expect((await loadWorkout(page))?.trainingStartedAt).toBeTruthy();
});

test("one tap starts, a second tap cannot skip, previous restores real time, and manual mode waits at zero", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T02:00:00Z") });
  await guest(page, 360, 740);
  await button(page, "健身指引").click();
  const ai = await preview(page, { ...intervals, items: intervals.items.slice(0, 3) });
  await button(ai, "加入今日課表").click();
  await button(page.locator(".workout-plan-sheet"), "開始訓練").click();
  await expect(page.locator(".interval-settings > summary")).toContainText("自動換段");
  await page.locator(".interval-settings > summary").click();
  await expect(page.getByLabel("自動換段")).toBeChecked();
  await button(page, "開始第 1 段").dblclick();
  await expect(button(page, "暫停")).toBeVisible();
  await page.clock.fastForward(32000);
  await button(page, "下一段").click();
  await expect(page.locator(".interval-confirm")).toBeInViewport();
  await button(page, "確認提早結束").click();
  await expect(page.locator(".interval-title")).toContainText("第 2 / 3 段");
  await page.clock.fastForward(1500);
  await button(page, "上一段").click();
  await expect(page.locator(".interval-title")).toContainText("第 1 / 3 段");
  await expect(page.getByRole("timer")).toHaveText(/04:2[5-8]/);
  expect((await loadWorkout(page))!.items[0].entries[0].completed).toBe(false);
  await page.getByLabel("自動換段").uncheck();
  await page.clock.fastForward(301000);
  await expect(page.locator(".interval-display")).toContainText("本段時間到");
  await button(page, "完成並換段").click();
  await page.clock.fastForward(1000);
  await button(page, "開始第 2 段").click();
  await page.getByLabel("自動換段").check();
  await page.clock.fastForward(601000);
  await expect(button(page, "儲存並打卡")).toBeVisible();
  await expect(page.locator(".checkin-drawer")).toHaveCount(0);
  expect((await loadWorkout(page))!.items.every(m => m.entries[0].completed && !m.entries[0].speedKmh)).toBe(true);
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".exercise-entry-card").last().locator(".exercise-row__entries")).toContainText("坡度 8% · 速度 4.0 km/h");
});

test("screen wake lock is opt-in, releases on pause and returns after visibility or resume", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T02:00:00Z") });
  await page.addInitScript(() => {
    const events: string[] = [];
    let current: EventTarget & { released?: boolean; release?: () => Promise<void> };
    Object.assign(window, { screenEvents: events, releaseScreen: () => current?.release?.() });
    Object.defineProperty(navigator, "wakeLock", { value: { request: async (type: string) => {
      const handle = Object.assign(new EventTarget(), { released: false, release: async () => {
        if (handle.released) return;
        handle.released = true;
        events.push("release");
        handle.dispatchEvent(new Event("release"));
      } });
      current = handle;
      events.push(type);
      return handle;
    } } });
  });
  await guest(page);
  await button(page, "健身指引").click();
  const dialog = await preview(page, intervals);
  await button(dialog, "加入今日課表").click();
  await button(page.locator(".workout-plan-sheet"), "開始訓練").click();
  await button(page, "開始第 1 段").click();
  const events = () => page.evaluate(() => (window as unknown as { screenEvents: string[] }).screenEvents);
  expect(await events()).toEqual([]);
  await page.locator(".interval-settings > summary").click();
  await page.getByLabel("保持螢幕亮起").check();
  await expect.poll(events).toEqual(["screen"]);
  await page.evaluate(async () => {
    await (window as unknown as { releaseScreen: () => Promise<void> }).releaseScreen();
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(events).toEqual(["screen", "release", "screen"]);
  await page.clock.fastForward(1000);
  await button(page, "暫停").click();
  await expect.poll(events).toEqual(["screen", "release", "screen", "release"]);
  await page.clock.fastForward(1000);
  await button(page, "繼續").click();
  await expect.poll(events).toHaveLength(5);
  await button(page, "動作庫").click();
  await expect.poll(events).toHaveLength(6);
});
