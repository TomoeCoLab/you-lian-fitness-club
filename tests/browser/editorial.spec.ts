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

test("the journal cover respects reduced motion and leaves the calendar and day index accessible by keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await guest(page, 1440, 900);
  const film = page.locator(".cover-film video");
  await expect(film).toHaveAttribute("poster", "/club/shore.webp");
  expect(await film.evaluate((el: HTMLVideoElement) => el.paused && el.muted && el.playsInline)).toBe(true);
  await expect(button(page, "播放封面影片")).toBeVisible();
  await expect(button(page, "換照片")).toHaveCount(0);
  await expect(page.locator(".site-header").getByRole("button", { name: "今天有練" })).toHaveCount(0);
  const headline = button(page, "今天想怎麼練？");
  await headline.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "今天的訓練" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(headline).toBeFocused();
  await button(page, "上個月").click();
  await button(page, "今天").click();
  await expect(page.locator(".calendar-day[aria-current=date]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".calendar-day[aria-current=date]")).toBeInViewport();
  const profile = page.locator(".profile-trigger");
  await profile.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "資料備份與通知" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "今天有練" })).toBeFocused();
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
  const jump = rows.first().getByRole("heading").getByRole("button");
  await expect(jump).toHaveAccessibleName(/^01.*前往此動作$/);
  const number = jump.locator("span:first-child");
  await expect(number).toHaveText("01");
  expect(await number.evaluate(el => {
    const text = document.createRange();
    text.selectNodeContents(el);
    return text.getClientRects().length;
  })).toBe(1);
  expect(await plan.locator(".plan-tools").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, "拖曳排序農夫走路").press("Alt+ArrowUp");
  await expect(rows.first()).toContainText("農夫走路");
  await expect(button(page, "移除農夫走路")).toHaveCount(0);
  await rows.first().locator(".plan-details-trigger").click();
  await button(page, "移除農夫走路").click();
  await expect(rows).toHaveCount(2);
  await button(page, "復原剛才移除的動作").click();
  await expect(rows.first()).toContainText("農夫走路");
  expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, "關閉今日課表").click();
  await expect(search(page)).toHaveValue("槓鈴臥推");
});

test("creating an exercise preserves the search and lets the next movement be added immediately", async ({ page }) => {
  await guest(page);
  await button(page, "健身指引").click();
  await search(page).fill("槓鈴臥推");
  await button(page, "新增").click();
  await button(page, "自訂動作").click();
  const editor = page.getByRole("dialog", { name: "建立自訂動作" });
  await editor.getByLabel("動作名稱").fill("彈力帶暖肩");
  await button(page, "加入今日訓練").click();
  await expect(button(page, "今日課表 · 1")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(search(page)).toHaveValue("槓鈴臥推");
  await button(page, "加入槓鈴臥推").click();
  await button(page, "今日課表 · 2").click();
  const movements = page.locator(".plan-exercise h3");
  await expect(movements).toHaveCount(2);
  await expect(movements.first()).toContainText("彈力帶暖肩");
  await expect(movements.last()).toContainText("槓鈴臥推");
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
    await page.route("**/club/gym-*.webp", route => route.abort());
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
    await button(page, "日曆").click();
    await button(page, "今天想怎麼練？").click();
    await button(page, "練完了，來打卡").click();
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
  await page.locator(".profile-trigger").click();
  await page.getByRole("menuitem", { name: "今天有練" }).click();
  await page.getByRole("radio", { name: /一般紀錄/ }).click();
  await checkPicker(".photo-input");
});

test("the film remains pinned as the journal slides over it and a manual pause survives scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await guest(page);
  const cover = page.locator(".journal-opening");
  const sheet = page.locator(".journal-sheet");
  const initial = (await sheet.boundingBox())!.y;
  const film = cover.locator("video");
  const supported = await film.evaluate((v: HTMLVideoElement) => !!v.canPlayType('video/mp4; codecs="avc1.4D401F"'));
  if (supported) {
    await button(page, "暫停封面影片").click();
    await expect(button(page, "播放封面影片")).toBeVisible();
  }
  await page.evaluate(y => window.scrollTo(0, y), Math.floor(initial / 3));
  await expect.poll(async () => (await sheet.boundingBox())!.y).toBeLessThan(initial * .7);
  expect((await cover.boundingBox())!.y).toBeCloseTo(0);
  await page.evaluate(y => window.scrollTo(0, y), initial);
  await expect(page.locator(".ink-title")).toBeHidden();
  await expect(page.locator(".cover-play")).toBeHidden();
  await button(page, "日曆").click();
  await expect(button(page, "今天想怎麼練？")).toBeInViewport();
  expect(await film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  if (supported) {
    await button(page, "播放封面影片").click();
    await expect(button(page, "暫停封面影片")).toBeVisible();
  }
});

test("the cover only loads on request with reduced motion and loops without server byte ranges", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const requests: (string | undefined)[] = [];
  await page.route("**/club/shore.mp4", route => {
    requests.push(route.request().headers().range);
    return route.fulfill({ status: 200, contentType: "video/mp4", path: "public/club/shore.mp4" });
  });
  await guest(page);
  const film = page.locator(".cover-film video");
  await expect(button(page, "播放封面影片")).toBeVisible();
  expect(requests).toHaveLength(0);
  await button(page, "播放封面影片").click();
  await expect(film).toHaveAttribute("src", /^blob:/);
  const playable = await film.evaluate((v: HTMLVideoElement) => !!v.canPlayType('video/mp4; codecs="avc1.4D401F"'));
  if (playable) {
    await expect(button(page, "暫停封面影片")).toBeVisible();
    await film.evaluate((v: HTMLVideoElement) => { v.currentTime = v.duration - .3; });
    await expect.poll(() => film.evaluate((v: HTMLVideoElement) =>
      v.currentTime > .1 && v.currentTime < 2 && !v.paused && !v.error)).toBe(true);
    await button(page, "暫停封面影片").click();
    await button(page, "播放封面影片").click();
    await expect(button(page, "暫停封面影片")).toBeVisible();
  }
  expect(requests).toEqual([undefined]);
});

test("landscape keeps the cover controls and the active routine above the bottom navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await guest(page, 568, 320);
  await button(page, "今天想怎麼練？").click();
  await button(page, "自己選動作").click();
  await button(page, "加入原地踏步").click();
  await button(page, "日曆").click();
  const nav = page.locator(".mobile-nav");
  const plan = page.locator(".today-plan");
  const pause = button(page, "播放封面影片");
  for (const control of [plan, pause]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    expect((await control.boundingBox())!.y + (await control.boundingBox())!.height).toBeLessThan((await nav.boundingBox())!.y);
  }
  await plan.click();
  await button(page, "查看今日課表").click();
  await expect(page.locator(".workout-plan-sheet")).toContainText("原地踏步");
});

test("the day index still opens on the poster when the cover film cannot load", async ({ page }) => {
  await page.route("**/club/shore.mp4", route => route.abort());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await guest(page);
  await expect(page.locator(".cover-film img")).toHaveAttribute("src", "/club/shore.webp");
  await expect(page.locator(".cover-play")).toHaveCount(0);
  await button(page, "今天想怎麼練？").click();
  await button(page, "自己選動作").click();
  await expect(search(page)).toBeVisible();
});

test("exercise filters preview a count, cancel cleanly and keep the applied choice on reload", async ({ page }) => {
  await guest(page);
  await button(page, "健身指引").click();
  const list = page.locator(".exercise-list-row");
  const count = await list.count();
  expect(count).toBeGreaterThan(100);
  await button(page, "篩選").click();
  const dialog = page.getByRole("dialog", { name: "篩選動作" });
  await dialog.getByRole("button", { name: "胸", exact: true }).click();
  await dialog.locator(".equipment-card").filter({ hasText: "啞鈴" }).click();
  const apply = dialog.locator(".primary-button");
  const n = Number((await apply.innerText()).match(/\d+/)?.[0]);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(count);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(list).toHaveCount(count);
  await button(page, "篩選").click();
  await dialog.getByRole("button", { name: "胸", exact: true }).click();
  await dialog.locator(".equipment-card").filter({ hasText: "啞鈴" }).click();
  await apply.click();
  await expect(list).toHaveCount(n);
  await expect(page.locator(".filter-summary")).toContainText("胸、啞鈴");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(list).toHaveCount(n);
  await button(page, "重設").click();
  await expect(list).toHaveCount(count);
});

test("last set deletion offers a reachable undo, including on a short phone", async ({ page }) => {
  await guest(page, 320, 568);
  await button(page, "健身指引").click();
  await search(page).fill("槓鈴臥推");
  await button(page, "加入槓鈴臥推").click();
  await button(page, "開始訓練").click();
  await page.getByLabel("第 1 組重量").fill("32.5");
  await expect(button(page, "刪除第 1 組")).toBeHidden();
  await expect(page.locator(".plate-calculator")).toBeHidden();
  const rows = page.locator(".set-editor__row");
  await expect(rows).toHaveCount(3);
  await button(page, "編輯組數").click();
  await button(page, "刪除第 3 組").click();
  await expect(rows).toHaveCount(2);
  await button(page, "復原剛才刪除的內容").click();
  await expect(rows).toHaveCount(3);
  for (let i = 3; i > 0; i--) {
    await button(page, "刪除第 " + i + " 組").click();
  }
  await expect(page.locator(".guide-empty-undo")).toBeInViewport();
  const undo = button(page, "復原剛才刪除的內容");
  await expect(undo).toBeInViewport();
  await undo.click();
  await expect(undo).toHaveCount(0);
  await page.locator(".guide-start").click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel("第 1 組重量")).toHaveValue("32.5");
});

test("the schedule, progress and template library are separate keyboard-accessible views", async ({ page }) => {
  await guest(page);
  await button(page, "健身指引").click();
  await button(page, "課表與進度").click();
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("課表庫").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("一週安排")).toBeFocused();
  await expect(page.locator(".weekly-plan select")).toHaveCount(7);
  await expect(page.locator(".template-grid")).toBeHidden();
  await page.keyboard.press("End");
  await expect(tab("訓練進度")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".weekly-plan")).toBeHidden();
  await page.keyboard.press("Home");
  await expect(tab("課表庫")).toBeFocused();
  const preview = button(page, "查看課表").first();
  await expect(button(page, "複製")).toHaveCount(0);
  await preview.click();
  await expect(page.locator(".template-card--preview h3")).toBeFocused();
  await expect(button(page, "複製")).toBeInViewport();
  await button(page, "收起課表").click();
  await expect(preview).toBeFocused();
  await expect(button(page, "複製")).toHaveCount(0);
});
