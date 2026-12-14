import assert from "node:assert/strict";

// Check the actual content independently of the app's completion marker. A
// late chart, a scoreboard alone, or the old tab must never pass as ready.
function watchContent({ selectors, documentLoad = false }) {
  const watch = start => Promise.all(selectors.map(selector => new Promise(resolve => {
    function frame() {
      const boxes = Array.from(document.querySelectorAll(selector), element => element.getBoundingClientRect());
      // One series can be below the fold or a valid horizontal zero line.
      // Both must be drawn and some data must intersect the viewport.
      const chart = selector.includes("game-flow-chart");
      const ready = !chart || (boxes.length === 2 && boxes.every(box => box.width > 0));
      if (ready && boxes.some(box => box.width && (box.height || chart) && box.bottom > 0 && box.top < innerHeight)) {
        requestAnimationFrame(() => resolve(performance.now() - start));
      } else if (performance.now() - start > 10_000) {
        resolve(null);
      } else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })));
  if (documentLoad) window.gamePaint = watch(0);
  else document.addEventListener("click", () => {
    window.gamePaint = watch(performance.now());
  }, { once: true, capture: true });
}

export async function gamesJourney({ page, mobile, fixture, cold, date, open, record, records, queriesSince }) {
  const timings = "sportsball-navigation-content";
  const count = () => page.evaluate(name => performance.getEntriesByName(name).length, timings);
  const requests = [];
  const track = request => {
    if (request.isNavigationRequest() || new URL(request.url()).searchParams.has("_rsc")) requests.push(request);
  };
  async function save(steps) {
    const values = await page.evaluate(() => window.gamePaint);
    for (const [i, step] of steps.entries()) {
      const value = values[i];
      assert.ok(Number.isFinite(value) && value > 0, `Missing visible Games content for ${step}`);
      record({ event: "web-vital", route: "games/" + step, name: "GAME_CONTENT", value });
    }
  }
  async function tap(step, target, selector, { local = false, queries = 0, scoreboard = false } = {}) {
    const selectors = scoreboard ? [".workspace-game-hero", selector] : [selector];
    const before = await count();
    await page.evaluate(watchContent, { selectors });
    const start = records.length;
    requests.length = 0;
    if (mobile) await target.tap();
    else await target.click();
    await page.waitForFunction(({ timings, before }) =>
      performance.getEntriesByName(timings).length > before, { timings, before });
    await save(scoreboard ? ["scoreboard", step] : [step]);
    const detail = await page.evaluate(name => performance.getEntriesByName(name).at(-1).detail, timings);
    assert.equal(detail.gameStep, step === "week" || step === "day-back" ? "day" : step);
    assert.ok(requests.length <= (local ? 0 : 1), `Extra route requests during ${step}`);
    assert.ok(queriesSince(start) <= (cold ? queries : 0), `Unexpected SQL during ${step}`);
    if (local) assert.equal(records.slice(start).filter(r => r.event === "session-check").length, 0);
  }

  await page.addInitScript(watchContent, { selectors: [".slate-game"], documentLoad: true });
  await open("home", `/?season=20252026&date=${date}`, ".slate-game", 0);
  await save(["launch"]);
  assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0].redirectCount), 0);
  page.on("request", track);
  const day = date => `.workspace-schedule-week a[href*='date=${date}']`;
  const next = fixture ? "2025-10-11" : "2025-10-08";
  await tap("day", page.locator(day(next)), day(next) + '[aria-current="date"]', { local: true });
  await tap("day-back", page.locator(day(date)), day(date) + '[aria-current="date"]', { local: true });
  const following = fixture ? "2025-10-17" : "2025-10-14";
  await tap("week", page.getByRole("link", { name: "Next Week →" }),
    day(following) + '[aria-current="date"]', { queries: 1 });

  // The playoff fixture has all six panels, including a goal in overtime.
  const game = fixture ? "2025030111" : "2025020001";
  const gameDate = fixture ? "2026-04-20" : date;
  const link = `.slate-status a[href^="/games/${game}"]`;
  await open("games/slate", `/games?season=20252026&date=${gameDate}`, link, fixture ? 1 : 0);
  await tap("open", page.locator(link), "#scoring h2", { scoreboard: true, queries: 2 });
  const tabs = [
    ["team-stats", ".reference-team-comparison tbody tr", 2],
    ["box-score", '[aria-label="Game box score"] .game-choices', 4],
    ["lines", ".game-detail .unit-count", 1],
    ["game-flow", ".workspace-game-flow-chart path[data-game-flow-series]", 1],
    ["shot-map", "svg.reference-shot-rink", 0],
    ["scoring", "#scoring h2", 0],
  ];
  for (const repeat of [false, true]) {
    for (const [id, selector, queries] of tabs) {
      if (repeat && id === "scoring") continue;
      const local = repeat || id === "scoring";
      const target = page.locator(`nav[aria-label="Game views"] a[href*="view=${id}"]`);
      await tap(local ? "repeat-" + id : id, target, selector, { local, queries });
      assert.equal(await target.getAttribute("aria-current"), "page");
      if (id === "game-flow") assert.equal(await page.locator(selector).count(), 2);
    }
  }
  await tap("return", page.locator("a.workspace-return-link"), link);
  await tap("reopen", page.locator(link), "#scoring h2");
  page.off("request", track);
}
