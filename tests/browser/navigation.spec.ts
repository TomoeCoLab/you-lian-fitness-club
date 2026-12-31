import { expect, test, type Locator, type Page } from "@playwright/test";
import { todayKey } from "../../src/lib/date";

const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const position = (page: Page) => page.evaluate(() => window.scrollY);
const workoutKey = "you-lian:active-workout:v1:guest";
const backupKey = "you-lian:guest-templates:v1";
const customKey = "you-lian:custom-exercises:v1";
const search = (page: Page) => page.getByPlaceholder("搜尋動作、部位或器材");
const open = async (page: Page, width = 390, height = 844) => {
  await page.setViewportSize({ width, height });
  await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await button(page, "以訪客模式使用").click();
  await expect(page.locator(".today-training")).toBeVisible();
};

test("calendar, activity and guide always have exactly one navigation bar including tablet and landscape", async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  for (const [width, height] of [[320, 568], [360, 740], [390, 844], [412, 915], [700, 850], [701, 850],
    [760, 900], [761, 900], [768, 1024], [820, 1180], [844, 390], [1024, 768], [1025, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const nav = page.getByRole("navigation").filter({ visible: true });
    await expect(nav).toHaveCount(1);
    for (const name of ["我的紀錄", "健身指引", "日曆"]) {
      await button(nav, name).click();
      await expect(button(nav, name)).toHaveAttribute("aria-current", "page");
      await expect(button(nav, name)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name + " " + width).toBeLessThanOrEqual(width + 1);
      if (name === "健身指引") await expect(search(page)).toBeInViewport();
    }
  }
});

test("mobile views keep separate positions and Back closes the innermost guide, then the sheet", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(() => position(page)).toBe(300);
  await button(page, "我的紀錄").click();
  await expect.poll(() => position(page)).toBe(0);
  await button(page, "健身指引").click();
  await expect.poll(() => position(page)).toBe(0);
  await search(page).fill("椅子坐站");
  await button(page, "查看椅子坐站指引").click();
  await page.locator(".movement-guide-sheet .exercise-infographic__image-link").click();
  await expect(page.locator(".diagram-viewer__stage img")).toBeVisible();
  await button(page, "放大圖解").click();
  await expect(page.locator(".diagram-viewer__tools")).toContainText("150%");
  await page.goBack();
  await expect(page.locator(".diagram-viewer")).toHaveCount(0);
  await expect(page.locator(".movement-guide-sheet")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".movement-guide-sheet")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(search(page)).toHaveValue("椅子坐站");
  await button(page, "課表與進度").click();
  await page.goBack();
  await expect(page.locator(".training-library")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/guide$/);
  await button(page, "日曆").click();
  await expect.poll(() => position(page)).toBe(300);
  await button(page, "日曆").click();
  await button(page, "今天想怎麼練？").click();
  await button(page, "核心控制").click();
  await expect(page.getByLabel("使用情境")).toHaveValue("核心活動");
  await expect(page.locator(".template-card").first()).toBeVisible();
});

test("desktop long list preserves position, normalizes full-width punctuation and has no off-screen focus target", async ({ page }) => {
  await open(page, 1440, 900);
  await button(page, "健身指引").click();
  const list = page.locator(".exercise-list");
  const row = button(page, "查看臀橋指引");
  await row.scrollIntoViewIfNeeded();
  const top = await list.evaluate(el => el.scrollTop);
  expect(top).toBeGreaterThan(1200);
  await page.locator(".exercise-detail").evaluate(el => el.scrollTop = 900);
  await row.click();
  await expect(page.locator(".exercise-detail h2").first()).toHaveText("臀橋");
  await expect(page.locator(".exercise-detail h2").first()).toBeInViewport({ ratio: 1 });
  expect(await list.evaluate(el => el.scrollTop)).toBe(top);
  const detail = page.locator(".exercise-detail");
  await detail.evaluate(el => el.scrollTop = 300);
  const detailTop = await detail.evaluate(el => el.scrollTop);
  expect(detailTop).toBeGreaterThan(0);
  await button(page, "日曆").click();
  await button(page, "健身指引").click();
  await expect.poll(() => list.evaluate(el => el.scrollTop)).toBe(top);
  await expect.poll(() => detail.evaluate(el => el.scrollTop)).toBe(detailTop);
  await expect(search(page)).toBeInViewport();
  await search(page).fill("身後滑輪彎舉（貝氏彎舉）");
  await expect(button(page, "查看身後滑輪彎舉（貝氏彎舉）指引")).toBeVisible();
  await search(page).fill("不存在的動作");
  await button(page, "顯示全部動作").focus();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => {
    const rect = document.activeElement!.getBoundingClientRect();
    return rect.left >= 0 && rect.left < innerWidth && rect.right <= innerWidth + 1;
  })).toBe(true);
  await button(page, "顯示全部動作").click();
  await button(page, "收藏動作").click();
  await expect(list).toContainText("點動作旁的星號");
  await button(page, "顯示全部動作").click();
  await expect(button(page, "全部動作")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "查看臀橋指引")).toBeVisible();
});

test("backup counts templates, custom exercises and a draft, skips duplicate imports and links to restored content", async ({ page }) => {
  await open(page);
  const now = new Date().toISOString();
  const custom = { id: "my-movement", name: "跑步機", tracking: "time", bodyPart: "腿", restSeconds: 0, createdAt: now };
  const set = { durationSeconds: 300, reps: null, weight: null, speedKmh: 4, inclinePercent: 0 };
  const item = { exerciseId: custom.id, exerciseName: custom.name, bodyPart: "腿", tracking: "time", restSeconds: 0 };
  const template = { id: "my-template", name: "慢走測試", createdAt: now, updatedAt: now, items: [{ ...item, ...set, sets: 1, entries: [set] }] };
  const draft = { workoutDate: todayKey(), startedAt: now, updatedAt: now, items: [{ ...item, entries: [{ ...set, completed: false, id: "1" }] }] };
  const file = { name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
    format: "you-lian-guest", version: 1, checkins: [], local: { [backupKey]: [template], [customKey]: [custom], [workoutKey]: draft },
  })) };
  const importFile = async () => {
    await page.locator(".profile-trigger").click();
    await page.getByRole("menuitem", { name: "資料備份與通知" }).click();
    await page.locator(".backup-import input").setInputFiles(file);
  };
  await importFile();
  await expect(page.locator(".data-result")).toContainText("新增 1 張課表、1 個自訂動作");
  await expect(page.locator(".data-result")).toContainText("已還原訓練草稿");
  await button(page, "查看自訂課表").click();
  await expect(page.locator(".template-card h3")).toHaveText("慢走測試");
  await button(page, "關閉課表與進度").click();
  await search(page).fill("跑步機");
  await expect(page.locator(".filter-summary")).toContainText("1 個動作");
  await expect(page.locator(".exercise-list__empty")).toHaveCount(0);
  await expect(page.locator(".custom-movement-row")).toHaveCount(1);
  await button(page, "收藏跑步機").click();
  await button(page, "收藏動作").click();
  await expect(page.locator(".custom-movement-row")).toHaveCount(1);
  await importFile();
  await expect(page.locator(".data-result")).toContainText("略過 3 筆既有資料");
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).length, backupKey)).toBe(1);
});

test("cross-day checkout uses the original date, re-opens after deferral and carries only unfinished entries to today", async ({ page }) => {
  await open(page);
  await button(page, "健身指引").click();
  await button(page, "加入啞鈴胸推").click();
  const oldDate = "2026-09-08";
  const count = await page.evaluate(({ workoutKey, oldDate }) => {
    const draft = JSON.parse(localStorage.getItem(workoutKey)!);
    draft.workoutDate = oldDate;
    draft.trainingStartedAt = oldDate + "T04:00:00Z";
    draft.updatedAt = oldDate + "T04:16:00Z";
    draft.items[0].entries[0].completed = true;
    localStorage.setItem(workoutKey, JSON.stringify(draft));
    return draft.items[0].entries.length - 1;
  }, { workoutKey, oldDate });
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "稍後決定").click();
  await button(page, "處理跨日訓練").click();
  await button(page, "清空並開始今天").click();
  await button(page, "保留課表").click();
  await page.getByRole("button", { name: /完成前次打卡/ }).click();
  await expect(page.locator("#checkin-title")).toHaveText(`補記 ${oldDate} 的訓練`);
  await expect(page.locator(".field--duration input")).toHaveValue("16");
  await button(page, "完成打卡").click();
  await page.getByRole("button", { name: new RegExp(`把剩下 ${count} 組帶到今天`) }).click();
  const result = await page.evaluate(key => ({
    previous: JSON.parse(localStorage.getItem("rep-club:guest-checkins:v2")!).checkins,
    draft: JSON.parse(localStorage.getItem(key)!),
  }), workoutKey);
  expect(result.previous.length).toBe(1);
  expect(result.previous[0].date).toBe(oldDate);
  expect(result.previous[0].exercises[0].sets).toBe(1);
  expect(result.draft.workoutDate).toBe(todayKey());
  expect(result.draft.items[0].entries.length).toBe(count);
  expect(result.draft.items[0].entries.every((e: { completed: boolean }) => !e.completed)).toBe(true);
  await button(page, "開始訓練").click();
  await expect(page.locator(".active-workout-title")).toContainText("啞鈴胸推");
});

test("closing a local check-in keeps the photo, reload requests reselection, and discard clears only the draft", async ({ page }) => {
  await open(page);
  await button(page, "記下今天").click();
  await page.getByRole("radio", { name: /一般紀錄/ }).click();
  const note = page.getByPlaceholder("今天的狀態如何？");
  await note.fill("草稿照片測試");
  await page.locator(".photo-input input").setInputFiles({
    name: "test.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5V8AAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.locator(".photo-preview img")).toBeVisible();
  await button(page, "保留草稿").click();
  await button(page, "記下今天").click();
  await expect(page.locator(".photo-preview img")).toBeVisible();
  await expect(note).toHaveValue("草稿照片測試");
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "記下今天").click();
  await expect(page.getByRole("alert")).toContainText("照片未跨頁保存");
  await expect(button(page, "完成打卡")).toBeDisabled();
  await button(page, "略過照片").click();
  await button(page, "捨棄打卡草稿").click();
  await button(page, "確認捨棄").click();
  await button(page, "記下今天").click();
  await page.getByRole("radio", { name: /一般紀錄/ }).click();
  await expect(note).toHaveValue("");
  await expect(page.locator(".photo-preview img")).toHaveCount(0);
});
