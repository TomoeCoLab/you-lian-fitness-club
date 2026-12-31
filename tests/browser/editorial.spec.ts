import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const search = (page: Page) => page.getByRole("searchbox", { name: "搜尋動作、部位或器材" });
async function guest(page: Page, width = 390, height = 844) {
  await page.setViewportSize({ width, height });
  await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await button(page, "以訪客模式使用").click();
  await expect(page.locator(".today-training")).toBeVisible();
}

test("the photo journal waits for opt-in, respects manual selection and leaves the journal accessible by keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await guest(page, 1440, 900);
  const photo = page.locator(".photo-journal .club-photo");
  await expect(photo).toHaveAttribute("data-photo", "yuandong");
  await page.clock.fastForward(10000);
  await expect(photo).toHaveAttribute("data-photo", "yuandong");
  await button(page, "自動換圖").click();
  await page.clock.fastForward(10000);
  await expect(photo).toHaveAttribute("data-photo", "mukogawa");
  await button(page, "上一張訓練照片").click();
  await page.clock.fastForward(10000);
  await expect(photo).toHaveAttribute("data-photo", "yuandong");
  await expect(button(page, "自動換圖")).toHaveAttribute("aria-pressed", "false");
  await button(page, "上個月").click();
  await button(page, "今天").click();
  await expect(page.locator(".calendar-day[aria-current=date]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".calendar-day[aria-current=date]")).toBeInViewport();
  const profile = page.locator(".profile-trigger");
  await profile.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "資料備份與通知" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "攝影與字體授權" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(profile).toBeFocused();
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("custom and built-in rows support continuous selection, keyboard reordering and undo", async ({ page }) => {
  const names = ["客製重訓項目（左側）瑜珈墊彈力帶與輕啞鈴複合式肌耐力訓練 01", "農夫走路"];
  await page.addInitScript(entries => localStorage.setItem("you-lian:custom-exercises:v1",
    JSON.stringify(entries.map((name, i) => ({ id: "guest-" + i, name, bodyPart: "核心",
      tracking: "reps", createdAt: new Date().toISOString(), restSeconds: 45 })))), names);
  await guest(page, 320, 568);
  await button(page, "健身指引").click();
  await button(page, "自訂清單").click();
  await expect(page.locator(".custom-movement-row")).toHaveCount(2);
  for (const name of names) {
    await button(page, "加入" + name).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(button(page, "已加入" + name)).toBeDisabled();
  }
  await button(page, "全部動作").click();
  await search(page).fill("槓鈴臥推");
  await button(page, "加入槓鈴臥推").click();
  await button(page, "今日課表 · 3").click();
  const plan = page.locator(".workout-plan-sheet");
  const rows = plan.locator(".plan-exercise");
  await expect(rows).toHaveCount(3);
  const number = rows.first().locator("h3 span");
  await expect(number).toHaveText("01");
  expect(await number.evaluate(el => {
    const text = document.createRange();
    text.selectNodeContents(el);
    return text.getClientRects().length;
  })).toBe(1);
  expect(await plan.locator(".plan-tools").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, "拖曳排序農夫走路").press("Alt+ArrowUp");
  await expect(rows.first()).toContainText("農夫走路");
  await button(page, "移除農夫走路").click();
  await expect(rows).toHaveCount(2);
  await button(page, "復原剛才移除的動作").click();
  await expect(rows.first()).toContainText("農夫走路");
  expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, "關閉今日課表").click();
  await expect(search(page)).toHaveValue("槓鈴臥推");
});

test("the compact timer expands on demand and the running workout cannot cover the landscape index", async ({ page }) => {
  await guest(page, 320, 568);
  await button(page, "健身指引").click();
  await search(page).fill("槓鈴臥推");
  await button(page, "加入槓鈴臥推").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("第 1 組重量").fill("20");
  await button(page, "完成第 1 組").click();
  await expect(page.locator(".training-countdown")).toBeInViewport();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await button(page, "動作庫").click();
  const dock = page.locator(".guide-dock");
  await expect(button(page, "展開計時控制")).toBeVisible();
  expect(await dock.evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(80);
  expect(await button(page, "今日課表 · 1").evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await button(page, "展開計時控制").click();
  await button(page, "暫停計時").click();
  const remaining = await page.getByRole("timer").textContent();
  await button(page, "收合計時控制").click();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(button(page, "繼續計時")).toBeInViewport();
  await search(page).fill("椅子坐站");
  await button(page, "加入椅子坐站").click();
  await expect(button(page, "已加入椅子坐站")).toBeInViewport();
  await expect(button(page, "今日課表 · 2")).toBeInViewport();
  await button(page, "繼續訓練").click();
  await expect(page.getByRole("timer")).toHaveText(remaining!);
  await expect(page.locator(".active-workout-title")).toContainText("槓鈴臥推");
});

test.describe("Missing assets without an existing offline cache", () => {
  test.use({ serviceWorkers: "block" });

  test("retrying a failed sign-in check keeps a guest's direct guide link and readable instruction fallback", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
    await page.route("**/api/config", route => route.fulfill({ status: 503, json: { error: "Unavailable" } }));
    await page.goto("/#/guide", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("alert")).toContainText("目前無法載入");
    await page.unroute("**/api/config");
    await page.route("**/club/hiyoshi-*.webp", route => route.abort());
    await button(page, "重新嘗試").click();
    await expect(page.locator(".login-hero .club-photo")).toHaveAttribute("data-status", "failed");
    await page.route("**/exercise-guides/preview/*", route => route.abort());
    await button(page, "以訪客模式使用").click();
    await expect(button(page, "健身指引")).toHaveAttribute("aria-current", "page");
    await button(page, "查看原地踏步指引").click();
    const sheet = page.getByRole("dialog", { name: "原地踏步" });
    await expect(sheet.getByText("圖解暫無提供")).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "動作步驟" })).toBeVisible();
    await button(page, "加入今日課表").click();
    await expect(button(page, "查看今日課表")).toBeVisible();
  });
});

test("the journal counts sessions and training days separately and makes today's activity reachable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await guest(page);
  for (const count of [1, 2]) {
    await button(page, "今天有練").click();
    await button(page, "完成打卡").click();
    await expect(page.locator(".toast")).toContainText("今天也有練");
    await expect(page.locator(".calendar-foot")).toContainText("這個月練了 1 天");
    await button(page, "查看今天的 " + count + " 場訓練").click();
    await expect(page.locator(".toast")).toHaveCount(0);
    await expect(button(page, "查看 訪客 的 " + count + " 場訓練")).toBeInViewport();
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(button(page, "查看今天的 2 場訓練")).toBeVisible();
  await button(page, "健身指引").click();
  await button(page, "加入原地踏步").click();
  await button(page, "日曆").click();
  await expect(button(page, "開始訓練")).toBeVisible();
  await expect(page.locator(".today-training")).toContainText("原地踏步");
});

test("native file pickers only accept taps inside the visible photo and import controls", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await guest(page, 320, 640);
  const checkPicker = async (selector: string) => {
    const label = page.locator(selector);
    await label.scrollIntoViewIfNeeded();
    await expect.poll(() => label.evaluate(node => {
      const { left, right, top, height } = node.getBoundingClientRect();
      return [left - 2, left + 3, right - 3, right + 2].map(x =>
        node.contains(document.elementFromPoint(x, top + height / 2)));
    })).toEqual([false, true, true, false]);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), label.click()]);
    await chooser.setFiles([]);
  };
  await page.locator(".profile-trigger").click();
  await page.getByRole("menuitem", { name: "資料備份與通知" }).click();
  await checkPicker(".backup-import");
  await page.keyboard.press("Escape");
  await button(page, "今天有練").click();
  await page.getByRole("radio", { name: /一般紀錄/ }).click();
  await checkPicker(".photo-input");
});
