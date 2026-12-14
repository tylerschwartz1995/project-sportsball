import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS !== "1", "Requires synthetic database fixtures");

test("the displayed week switches locally with real links and expires on hide", async ({ page, isMobile }) => {
  await page.goto("/games?season=20252026&date=2025-10-10");
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const schedule = page.locator(".workspace-schedule-week");
  const day = (date: string) => schedule.locator(`a[href*="date=${date}"]`);
  const off = page.getByRole("heading", { name: "No games on Oct 11" });
  const game = page.locator(".slate-status a");
  let trips = 0;
  page.on("request", request => {
    if (request.isNavigationRequest() || new URL(request.url()).searchParams.has("_rsc")) trips++;
  });
  await day("2025-10-11").click();
  await expect(off).toBeVisible();
  await expect(day("2025-10-11")).toHaveAttribute("aria-current", "date");
  await expect(page).toHaveURL(/date=2025-10-11$/);
  await page.goBack();
  await expect(game).toHaveAttribute("href", /returnTo=.*2025-10-10/);
  await page.goForward();
  await expect(off).toBeVisible();
  if (isMobile) await day("2025-10-10").click();
  else await page.getByLabel("Jump to Date", { exact: true }).fill("2025-10-10");
  await expect(game).toBeVisible();
  await expect(page.locator(".slate-game strong")).toHaveText(["3", "0"]);
  expect(trips).toBe(0);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await day("2025-10-11").click();
  await expect(off).toBeVisible();
  expect(trips).toBe(1);
  await page.getByRole("link", { name: "Next Week →" }).click();
  await expect(page).toHaveURL(/date=2025-10-18$/);
  await expect(page.getByRole("heading", { name: "No games on Oct 18" })).toBeVisible();
  expect(trips).toBe(2);
});

test("an expired return to the original server selection requests that exact page once", async ({ page, isMobile }) => {
  const requests: URL[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.searchParams.has("_rsc")) requests.push(url);
  });
  const expire = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const steps = () => page.evaluate(() => performance.getEntriesByName("sportsball-navigation-content")
    .map(entry => (entry as PerformanceMeasure).detail.gameStep));
  await page.goto("/games?season=20252026&date=2025-10-10");
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const day = (suffix: string) => page.locator(`.workspace-schedule-week a[href*="date=2025-10-${suffix}"]`);
  await day("11").click();
  await expect(day("11")).toHaveAttribute("aria-current", "date");
  await expect.poll(steps).toEqual(["day"]);
  expect(requests).toHaveLength(0);
  await expire();
  const gate = Promise.withResolvers<void>();
  await page.route("**/games?*", async route => {
    await gate.promise;
    await route.continue();
  });
  try {
    if (isMobile) await day("10").click();
    else await page.getByLabel("Jump to Date", { exact: true }).fill("2025-10-10");
    await expect.poll(() => requests.map(url => url.searchParams.get("date"))).toEqual(["2025-10-10"]);
    await expect(page.locator(".slate-game")).toHaveCount(0);
    expect(await steps()).toEqual(["day"]);
  } finally {
    gate.resolve();
  }
  await expect(page.locator(".slate-game")).toBeVisible();
  await expect.poll(steps).toEqual(["day", "day"]);
  await day("11").click();
  await expect.poll(steps).toEqual(["day", "day", "day"]);
  expect(requests).toHaveLength(1);

  await page.goto("/games/2025030111?view=scoring");
  const panels = page.getByRole("navigation", { name: "Game views" });
  const tab = (name: string) => panels.getByRole("link", { name, exact: true });
  await expect(panels).toHaveAttribute("data-navigation-ready", "true");
  await tab("Team Stats").click();
  await expect.poll(steps).toEqual(["team-stats"]);
  await tab("Scoring").click();
  await expect.poll(steps).toEqual(["team-stats", "repeat-scoring"]);
  expect(requests).toHaveLength(2);
  await expire();
  await tab("Team Stats").click();
  await expect.poll(steps).toEqual(["team-stats", "repeat-scoring", "team-stats"]);
  await expect(page.locator(".reference-team-comparison tbody tr").first()).toBeVisible();
  expect(requests.slice(1).map(url => url.searchParams.get("view"))).toEqual(["team-stats", "team-stats"]);
});

test("repeat game panels keep filters and browser history without reloading", async ({ page }) => {
  await page.goto("/games/2024020001?view=lines");
  const views = page.getByRole("navigation", { name: "Game views" });
  const tab = (name: string) => views.getByRole("link", { name });
  const minimum = page.getByRole("button", { name: "5 min" });
  const empty = page.getByText("Shot locations are unavailable for this game.");
  await expect(views).toHaveAttribute("data-navigation-ready", "true");
  await minimum.click();
  await tab("Shot Map").click();
  await expect(empty).toBeVisible();
  let trips = 0;
  page.on("request", request => {
    if (request.isNavigationRequest() || new URL(request.url()).searchParams.has("_rsc")) trips++;
  });
  await tab("Lines").click();
  await expect(minimum).toHaveAttribute("aria-pressed", "true");
  await expect(tab("Lines")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/view=lines.*lineMin=300/);
  await page.goBack();
  await expect(empty).toBeVisible();
  await page.goForward();
  await expect(minimum).toHaveAttribute("aria-pressed", "true");
  await tab("Shot Map").click();
  await expect(empty).toBeVisible();
  expect(trips).toBe(0);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await tab("Lines").click();
  await expect(minimum).toHaveAttribute("aria-pressed", "true");
  expect(trips).toBe(1);
});

const slate = "/games?season=20252026&date=2025-10-10";

test("rapid game taps time the final panel even when earlier reads finish later", async ({ page }) => {
  await page.goto("/games/2025030111");
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const gate = Promise.withResolvers<void>();
  const views = page.getByRole("navigation", { name: "Game views" });
  await page.route("**/games/2025030111?*", async route => {
    await gate.promise;
    await route.continue();
  });
  try {
    for (const name of ["Team Stats", "Box Score", "Lines"]) {
      await views.getByRole("link", { name, exact: true }).click();
    }
  } finally {
    gate.resolve();
  }
  await expect(page.locator(".game-detail .unit-count")).toBeVisible();
  await expect(page).toHaveURL(/view=lines/);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName("sportsball-navigation-content")
    .map(entry => (entry as PerformanceMeasure).detail.gameStep))).toEqual(["lines"]);
});

test("hover or a cancelled touch warms only the shared game scripts", async ({ page, isMobile }) => {
  await page.goto(slate);
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const game = page.locator(".slate-status a");
  const reads: string[] = [];
  page.on("request", request => {
    const target = new URL(request.url());
    if (target.pathname === "/games/2025020001") reads.push(request.url());
  });
  const chunk = page.waitForRequest(request => request.resourceType() === "script" &&
    request.url().includes("/_next/static/chunks/"));
  if (isMobile) {
    const touch = await page.context().newCDPSession(page);
    const box = (await game.boundingBox())!;
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await chunk;
    await touch.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await touch.detach();
  } else {
    await game.hover();
    await chunk;
  }
  await expect(page).toHaveURL(slate);
  expect(reads).toHaveLength(0);
  if (isMobile) await game.tap();
  else await game.click();
  await expect(page.getByRole("region", { name: "Game box score" })).toBeVisible();
  expect(reads).toHaveLength(1);
});

// Pause the fresh read. A recent page should be usable even on a slow link.
async function holdGame(page: Page) {
  const gate = Promise.withResolvers<void>();
  await page.route("**/games/2025020001?*", async route => {
    await gate.promise;
    await route.continue();
  });
  return () => gate.resolve();
}

test("the schedule paints the correct scoreboard before the first game response", async ({ page }) => {
  await page.goto(slate);
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const release = await holdGame(page);
  const result = page.locator(".workspace-game-hero");
  try {
    await page.locator(".slate-status a").click();
    await expect(result.locator(".game-goals")).toHaveText(["3", "0"]);
    await expect(page.locator("a.workspace-return-link")).toHaveAttribute("href", slate);
    await expect(page).toHaveURL(slate);
    await expect(page.getByRole("region", { name: "Game box score" })).toHaveCount(0);
    // A scoreboard alone is not a completed details measurement.
    expect(await page.evaluate(() => performance.getEntriesByName("sportsball-navigation-content").length)).toBe(0);
  } finally {
    release();
  }
  await expect(page.getByRole("region", { name: "Game box score" })).toBeVisible();
  await expect(result.locator(".game-goals")).toHaveText(["3", "0"]);
  await expect(page).toHaveURL(/games\/2025020001/);
});

test("a recent game opens while revalidating and early controls target the game", async ({ page }) => {
  await page.goto(slate);
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const game = page.locator(".slate-status a");
  const back = page.locator("a.workspace-return-link");
  const goalies = page.getByRole("button", { name: "Goalies" });
  await game.click();
  await expect(goalies).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(slate);
  const release = await holdGame(page);
  try {
    await game.click();
    await expect(goalies).toBeVisible();
    await expect(back).toHaveAttribute("href", slate);
    await expect(page).toHaveURL(slate);
    await goalies.click();
  } finally {
    release();
  }
  await expect(page).toHaveURL(/games\/2025020001\?.*boxType=goalies/);
  await expect(goalies).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/No goalies recorded/)).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(slate);
  await expect(game).toBeVisible();
});

test("Game Flow draws the series, overtime and exact samples without a second chart load", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 760 });
  const response = await page.goto("/games/2025030111?view=game-flow");
  expect(await response!.text()).toMatch(/<path[^>]*data-game-flow-series/);
  const plot = page.getByRole("img", { name: /Cumulative chance quality/ });
  await expect(plot).toBeVisible();
  await expect(plot.locator("path[data-game-flow-series]")).toHaveCount(2);
  await expect(plot.locator("text").filter({ hasText: /^OT$/ })).toBeVisible();
  await expect(plot.locator("[data-goal-series]")).toHaveCount(3);
  const slider = page.getByRole("slider", { name: "Game time" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Overtime · 2:00, BOS 0.80 · UTA 0.40 xG");
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const tip = page.getByRole("tooltip");
  const first = plot.locator("[data-goal-series]").first();
  if (isMobile) await first.tap();
  else await first.hover();
  await expect(tip).toContainText("Goal · BOS");
  await expect(tip).toContainText("First period · 5:00");
  const info = await tip.boundingBox();
  expect(info!.x).toBeGreaterThanOrEqual(0);
  expect(info!.x + info!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await page.getByRole("button", { name: "5-minute pressure" }).click();
  await expect(page).toHaveURL(/flowChart=pressure/);
  await expect(page.locator("path[data-game-flow-series]")).toHaveCount(1);
  // Focus can move while the preceding chart filter is still settling.
  // Wait through the scroll restoration frames before pressing the key.
  await slider.focus();
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(slider).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", "Overtime · 1:45, BOS 0.00 · UTA 0.00 xG");
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", "Overtime · 2:00, BOS 0.60 · UTA 0.00 xG");
  await expect(tip).toContainText("Goal · BOS");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
