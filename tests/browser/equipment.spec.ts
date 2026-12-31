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
  await button(page, "完成打卡").click();
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  const choice = page.getByLabel("動作趨勢");
  await choice.selectOption({ label: "啞鈴胸推 · 一般負重 · 左右分開 · 公司專用" });
  await page.locator(".trend-toggle").click();
  await page.getByLabel("趨勢側別").selectOption("right");
  await expect(page.locator(".record-timeline strong")).toHaveText("9.072 kg");
  await page.getByLabel("趨勢側別").selectOption("left");
  await expect(page.locator(".record-timeline strong")).toHaveText("12 kg");
  await inspect(page, "split-trend");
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
  await page.clock.fastForward(31000);
  await button(page, "提早結束").click();
  await expect(page.locator(".interval-confirm")).toContainText("不計原訂距離");
  await button(page, "確認提早結束").click();
  await expect(page.locator(".interval-numbers")).not.toContainText("/500 m");
  await page.clock.fastForward(1000);
  await page.getByRole("button", { name: /補回剩餘/ }).click();
  await expect(page.locator(".interval-numbers")).toContainText("02:00 /500 m");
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
  await button(page, "完成打卡").click();
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  await page.getByLabel("動作趨勢").selectOption({ label: "輔助引體向上 · 輔助減重" });
  await page.locator(".trend-toggle").click();
  await expect(page.locator(".record-timeline strong")).toHaveText("−30 kg");
});

test("barbell plate math applies to the next set in either direction and remembers a private setup", async ({ page }) => {
  await open(page, 390);
  await page.getByPlaceholder("搜尋動作、部位或器材").fill("槓鈴臥推");
  await button(page, "加入槓鈴臥推").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("組間休息秒數").fill("0");
  const gear = page.locator(".gear-control");
  await gear.locator("summary").click();
  await gear.getByLabel("座椅／靠墊").fill("第 6 格");
  await gear.getByLabel("握把／器材備忘").fill("不公開的私人握把");
  await gear.locator("summary").click();
  const calculator = page.locator(".plate-calculator");
  await calculator.locator("summary").click();
  await calculator.getByLabel("空槓（kg）").fill("15");
  await calculator.getByLabel("可用槓片").fill("20, 10, 5, 2.5, 1.25");
  await calculator.getByLabel("目標總重（kg）").fill("78");
  await expect(calculator.locator(".plate-result")).toContainText("不超過目標可配 77.5 kg");
  await button(calculator, "帶入下一組").click();
  await expect(page.getByLabel("第 1 組重量")).toHaveValue("77.5");
  await button(page, "完成第 1 組").click();
  await inspect(page, "barbell");
  await button(calculator, "槓片算總重").click();
  await button(calculator, "每側增加 20 kg").click();
  await button(calculator, "每側增加 10 kg").click();
  await expect(calculator.locator(".plate-result")).toContainText("總重 75 kg");
  await button(calculator, "帶入下一組").click();
  await expect(page.getByLabel("第 2 組重量")).toHaveValue("75");
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "繼續訓練").click();
  await expect(gear.locator("summary")).toContainText("第 6 格");
  await calculator.locator("summary").click();
  await expect(calculator.getByLabel("空槓（kg）")).toHaveValue("15");
  await expect(calculator.getByLabel("可用槓片")).toHaveValue("20, 10, 5, 2.5, 1.25");
  await button(page, "完成第 2 組").click();
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".checkin-drawer")).not.toContainText("不公開的私人握把");
  expect(JSON.stringify(await workout(page))).not.toContain("第 6 格");
});

test("a guest can store and delete a private measurement and see assisted load without adding it to checkout", async ({ page }) => {
  await open(page, 360);
  await page.getByPlaceholder("搜尋動作、部位或器材").fill("輔助引體向上");
  await button(page, "加入輔助引體向上").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("組間休息秒數").fill("0");
  await page.getByLabel("第 1 組重量").fill("30");
  const panel = page.locator(".private-mass");
  await panel.locator("summary").click();
  await panel.getByLabel("體重（kg）").fill("77.5");
  await button(panel, "儲存體重").click();
  await expect(panel.locator(".private-load")).toContainText("約 47.5 kg");
  await inspect(page, "private-weight");
  expect(JSON.stringify(await workout(page))).not.toContain("77.5");
  await button(page, "完成第 1 組").click();
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".checkin-drawer")).not.toContainText(/77.5|47.5/);
  await button(page, "完成打卡").click();
  await expect(page.locator(".checkin-drawer")).toHaveCount(0);
  if (await page.locator(".active-workout-page").count()) await button(page, "動作庫").click();
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  await expect(page.locator(".records-view")).toContainText("最少輔助");
  await expect(page.locator(".records-view")).toContainText("−30 kg");
  await panel.locator("summary").click();
  await expect(panel).toContainText("77.5 kg");
  page.once("dialog", d => d.accept());
  await panel.getByRole("button", { name: /刪除.*體重/ }).click();
  await expect(panel).not.toContainText("77.5 kg");
  expect(await page.evaluate(() => localStorage.getItem("you-lian:private-weight:v1:guest"))).toBeNull();
});

test("actual external volume and bests agree from training through checkout and history", async ({ page }) => {
  await open(page);
  const ai = page.locator(".ai-workout-sheet");
  await button(page, "請 AI 設計課表").click();
  await ai.getByLabel("課表 JSON").fill(JSON.stringify({
    format: "you-lian-workout", version: 1, name: "啞鈴訓練量驗收",
    items: [{ exerciseId: "dumbbell-chest-press", phase: "main", restSeconds: 0,
      sets: [{ weight: 10, reps: 12 }, { weight: 12, reps: 10 }, { weight: 14, reps: 8 }] }],
  }));
  await button(ai, "預覽課表").click();
  await button(ai, "加入今日課表").click();
  await button(page.locator(".workout-plan-sheet"), "開始訓練").click();
  for (let i = 1; i <= 3; i++) await button(page, "完成第 " + i + " 組").click();
  await expect(page.locator(".set-editor .volume-strip")).toContainText("704 kg");
  await button(page, "儲存並打卡").click();
  await expect(page.locator(".checkin-drawer .volume-strip")).toContainText("704 kg");
  await button(page, "完成打卡").click();
  await expect(page.locator(".checkin-drawer")).toHaveCount(0);
  await button(page, "我的紀錄").click();
  await button(page, "我的訓練進度").click();
  await expect(page.locator(".record-peaks")).toContainText("14 kg × 8 次");
  await expect(page.locator(".record-peaks")).toContainText("704 kg");
  await page.locator(".trend-toggle").click();
  await expect(page.locator(".record-timeline")).toContainText("704 kg");
  await inspect(page, "personal-best");
});
