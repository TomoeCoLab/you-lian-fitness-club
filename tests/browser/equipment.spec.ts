import { test, expect, type Page, type Locator } from "@playwright/test";
import type { WorkoutDraft } from "../../src/types";

const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const workout = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("you-lian:active-workout:v1:guest")!) as WorkoutDraft);
async function open(page: Page, width = 390) {
  await page.setViewportSize({ width, height: 844 });
  await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await button(page, "以訪客模式使用").click();
  await button(page, "健身指引").click();
}
async function inspect(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(1);
  if (process.env.YL_REVIEW_DIR) await page.screenshot({ path: process.env.YL_REVIEW_DIR + "/" + name + ".png", fullPage: true });
}

test("mobile records both sides and converts only unfinished sets, keeping machine names out of the workout", async ({ page }) => {
  await open(page, 360);
  await page.getByPlaceholder("搜尋動作、部位或器材").fill("啞鈴胸推");
  await button(page, "加入啞鈴胸推").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("組間休息秒數").fill("0");
  await page.getByLabel("第 1 組重量").fill("10");
  await page.getByLabel("第 2 組重量").fill("12");
  await button(page, "完成第 1 組").click();
  const gear = page.locator(".gear-control");
  await gear.locator("summary").click();
  await gear.getByLabel("重量單位").selectOption("lb");
  await expect(page.getByLabel("第 1 組重量")).toHaveValue("10");
  await expect(page.getByLabel("第 2 組重量")).toHaveValue("26.455");
  await gear.getByLabel("重量記法").selectOption("split");
  await gear.getByLabel("機台暱稱").fill("公司專用");
  await button(gear, "新增機台").click();
  await page.getByLabel("第 2 組右側重量").fill("20");
  await page.getByLabel("第 2 組右側次數").fill("7");
  await button(page, "完成第 2 組").click();
  await inspect(page, "split-load");
  const draft = await workout(page);
  expect(JSON.stringify(draft)).not.toContain("公司專用");
  expect(draft.items[0].entries[1]).toMatchObject({ basis: "split", rightWeight: 20, rightReps: 7, unit: "lb", completed: true });
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".exercise-row__entries")).toContainText("每手 10 kg");
  await expect(page.locator(".exercise-row__entries")).toContainText("右 20 lb × 7 次");
});

test("new custom rower uses distance and cadence and shows split pace in training and checkout", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T02:00:00Z") });
  await open(page);
  await button(page, "自訂動作").click();
  const dialog = page.getByRole("dialog", { name: "建立自訂動作" });
  await dialog.getByLabel("動作名稱").fill("水阻訓練");
  await dialog.getByLabel("紀錄方式").selectOption("time");
  await dialog.getByLabel("器材記錄類型").selectOption("rower");
  await button(dialog, "加入今日訓練").click();
  await button(page.locator(".workout-plan-sheet"), "開始訓練").click();
  await button(page, "本段設定").click();
  const settings = page.locator(".interval-edit");
  await expect(settings.getByText("坡度（%）")).toHaveCount(0);
  await settings.getByLabel("時間（秒）").fill("120");
  await settings.getByLabel("距離（m）").fill("500");
  await settings.getByLabel("槳頻（槳/分）").fill("25");
  await button(settings, "套用本段設定").click();
  await expect(page.locator(".interval-numbers")).toContainText("02:00 /500 m");
  await inspect(page, "rower");
  await button(page, "開始第 1 段").click();
  await page.clock.fastForward(121000);
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".exercise-row__entries")).toContainText("槳頻 25 槳/分 · 配速 02:00 /500 m");
});

test("assisted pull-ups show a minus sign for positive assistance and allow a separate bodyweight set", async ({ page }) => {
  await open(page);
  await page.getByPlaceholder("搜尋動作、部位或器材").fill("輔助引體向上");
  await button(page, "加入輔助引體向上").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("組間休息秒數").fill("0");
  await page.getByLabel("第 1 組重量").fill("30");
  await button(page, "完成第 1 組").click();
  await page.locator(".gear-control summary").click();
  await page.getByLabel("記錄類型").selectOption("bodyweight");
  await button(page, "完成第 2 組").click();
  await button(page, "儲存並打卡").click();
  const rows = page.locator(".exercise-row__entries");
  await expect(rows).toContainText("輔助 −30 kg");
  await expect(rows).toContainText("自重 ×");
  await inspect(page, "assisted-checkout");
});
