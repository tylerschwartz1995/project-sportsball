// Each journey starts in a new browser context. Only the first starts with an
// empty server cache. Timings come from the app's two-frame content markers.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { fixture, withServer } from "./server.mjs";
import { gamesJourney } from "./games.mjs";
import { verifySessionReuse } from "./sessions.mjs";

const date = fixture ? "2025-10-10" : "2025-10-07";
const game = fixture ? "2025020001" : "2025020003";
const team = fixture ? "59" : "10";
const rounds = 3;
const records = [];
const failures = [];
const run = new Date().toISOString();
const source = fixture ? "fixture" : "archive";
let currentDevice;
function record(event) {
  records.push({ device: currentDevice, ...event, source, run, recordedAt: new Date().toISOString() });
}

const assets = JSON.parse(readFileSync("navigation-assets.generated.json", "utf8"));
for (const path of ["/games/[id]", "/players", "/teams", "/standings", "/search"]) {
  assert.ok(assets[path]?.length, `Missing production asset hints for ${path}`);
}
const trace = JSON.parse(readFileSync(".next/server/app/games/page.js.nft.json", "utf8"));
assert.ok(trace.files.some(path => path.endsWith("/navigation-assets.generated.json")),
  "Missing asset hints in the production server package");

try {
  let controls;
  await withServer(2, event => controls ? controls.push(event) : record(event), async (origin, token) => {
    const browser = await chromium.launch();
    try {
      for (const device of ["desktop", "mobile"]) {
        currentDevice = device;
        for (let i = 0; i < rounds; i++) await journey(browser, origin, device, i);
      }
    } finally {
      await browser.close();
    }
    if (fixture) {
      // Keep these synthetic control requests out of the timed sample.
      controls = [];
      await verifyRefresh(origin, token, controls);
    }
  });
  checkBudgets();
  if (fixture) await verifySessionReuse();
} finally {
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/performance.jsonl", records.map(r => JSON.stringify(r)).join("\n") + "\n");
}

async function verifyRefresh(origin, token, events) {
  const refresh = secret => fetch(origin + "/api/ingestion/revalidate", {
    method: "POST", headers: { authorization: "Bearer " + secret }, redirect: "error",
  });
  async function read() {
    const start = events.length;
    const response = await fetch(origin + "/teams?season=20242025&view=basic", {
      headers: { cookie: "__Secure-neon-auth.session_token=fixture" }, redirect: "error",
    });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Utah Hockey Club/);
    const entry = events.slice(start).find(r => r.event === "page-read" && r.route === "teams/directory");
    assert.ok(entry, "Missing archive read");
    return entry;
  }
  assert.ok((await read()).cacheFills > 0);
  assert.equal((await refresh("invalid")).status, 401);
  assert.equal((await read()).queries, 0, "Rejected invalidation changed the cache");
  assert.equal((await refresh(token)).status, 200);
  assert.ok((await read()).queries > 0, "Ingestion did not expire the archive");
  assert.equal((await read()).queries, 0, "Refreshed archive was not reused");
  console.log("Authorized refresh invalidated the archive. The following read reused it.");
}

function checkBudgets() {
  for (const device of ["desktop", "mobile"]) {
    const times = records.filter(r => r.device === device && r.event === "web-vital");
    const delays = times.filter(r => r.name === "SEARCH_CONTENT").map(r => r.debounceMs);
    assert.equal(delays.length, rounds);
    assert.ok(delays.every(Number.isFinite), "Missing search typing delay");
    const delay = delays.sort((a, b) => a - b)[Math.floor(rounds / 2)];
    if (delay < 100 || delay >= 290) failures.push(`Unexpected median search delay on ${device}`);
    for (const [name, desktop, mobile] of [
      ["NAV_CONTENT", 250, 475],
      // Only the controlled fixture guarantees a matching standings snapshot.
      ["TAB_CONTENT", 150, fixture ? 150 : 475],
      ["SORT_CONTENT", 150, 250],
      ["GAME_CONTENT", 300, 550],
      ["SEARCH_CONTENT", 450, 750],
      ["PAGE_CONTENT", 1000, 3000],
    ]) {
      const group = times.filter(r => r.name === name);
      assert.ok(group.length, `Missing ${name} measurements`);
      for (const route of new Set(group.map(r => r.route))) {
        const values = group.filter(r => r.route === route).map(r => Math.round(r.value)).sort((a,b) => a-b);
        assert.equal(values.length, rounds);
        const median = values[Math.floor(values.length/2)];
        console.log(`${device} ${route} ${name} · ${median} ms median (${values.join(", ")})`);
        const phone = device === "mobile";
        const games = name === "GAME_CONTENT";
        const quick = games && /^games\/(day|day-back|scoreboard|repeat-.+|return|reopen)$/.test(route);
        const limit = games && route === "games/launch" ? (phone ? 3000 : 1000)
          : quick ? (phone ? 200 : 125) : phone ? mobile : desktop;
        if (median > limit) {
          failures.push(`Slow ${device} ${name} for ${route}`);
        }
      }
    }
  }
  for (const row of records) {
    if (row.event.endsWith("-error")) failures.push("Database read failed");
    if (row.event === "page-budget") {
      if (row.requests !== 0) failures.push(`Background requests on ${row.route}`);
      if (row.nodes > 2300 || row.bytes > 85_000 || !row.bytes) failures.push(`Page size on ${row.route}`);
      if (row.queries > row.maxQueries) failures.push(`Unexpected SQL on ${row.route}`);
    }
  }
  const queued = records.filter(row => row.event === "page-read");
  assert.ok(queued.length, "No server read measurements");
  assert.ok(queued.every(row => row.maxPoolWaitMs < 500 && row.maxQueued <= 2),
    "Server requests are overwhelming the two-connection pool");
  assert.ok(records.some(r => r.event === "database-query"), "No SQL measurements");
  assert.ok(records.some(r => r.event === "page-read" && r.cacheHits > 0), "No cache hits");
  if (fixture) assert.ok(records.some(r => r.event === "session-check"), "Missing auth timings");
  assert.deepEqual(failures, []);
}

async function journey(browser, origin, device, round) {
  const mobile = device === "mobile";
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: mobile, hasTouch: mobile,
  });
  const cold = !mobile && round === 0;
  if (fixture) await page.context().addCookies([{
    name: "__Secure-neon-auth.session_token", value: "fixture", domain: "localhost", path: "/",
    secure: true, httpOnly: true, sameSite: "Lax",
  }]);
  page.setDefaultTimeout(12_000);
  page.on("pageerror", error => failures.push(error.message));
  await page.route("**/*", route => route.request().url().startsWith(origin + "/")
    ? route.continue() : route.abort());
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false, latency: 120, downloadThroughput: 500_000, uploadThroughput: 200_000,
    });
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }

  const navMark = "sportsball-navigation-content";
  const count = () => page.evaluate(label => performance.getEntriesByName(label).length, navMark);
  const queriesSince = start => records.slice(start).filter(row => row.fingerprint).length;
  async function measure(route, name, previous = 0) {
    const label = name === "PAGE_CONTENT" ? "sportsball-document-content" : navMark;
    await page.waitForFunction(({ label, previous }) =>
      performance.getEntriesByName(label).length > previous, { label, previous });
    const detail = await page.evaluate(label => performance.getEntriesByName(label).at(-1).detail, label);
    assert.equal(detail.name, name === "SORT_CONTENT" ? "NAV_CONTENT" : name);
    record({ event: "web-vital", route, device, ...detail, name });
  }

  async function open(route, path, selector, coldLimit) {
    const start = records.length;
    const response = await page.goto(origin + path, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    await page.locator(selector).first().waitFor();
    await measure(route, "PAGE_CONTENT");
    const info = await page.evaluate(() => ({
      requests: performance.getEntriesByType("resource").filter(r => r.name.includes("_rsc=")).length,
      nodes: document.querySelectorAll("*").length,
      bytes: performance.getEntriesByType("navigation")[0].encodedBodySize,
    }));
    const queries = queriesSince(start);
    record({ event: "page-budget", route, device, queries, maxQueries: cold ? coldLimit : 0, ...info });
    console.log(`${device} ${route} · ${queries} SQL · ${info.requests} background · ${info.nodes} nodes · ${info.bytes} bytes`);
  }

  async function sortColumn(route, path, key, coldLimit) {
    const selector = `th a[href*="sort=${key}&"]`;
    await open(route, path, selector, coldLimit);
    const start = records.length;
    const previous = await count();
    const requests = [];
    const track = request => {
      if (new URL(request.url()).searchParams.has("_rsc") || request.isNavigationRequest()) {
        requests.push(request.resourceType());
      }
    };
    page.on("request", track);
    const target = page.locator(selector).first();
    if (mobile) await target.tap();
    else await target.click();
    await measure(route, "SORT_CONTENT", previous);
    assert.equal(new URL(page.url()).searchParams.get("sort"), key);
    assert.equal(await page.locator('th[aria-sort="descending"] a').first()
      .evaluate(link => new URL(link.href).searchParams.get("sort")), key);
    // The archive has enough rows to check that sorting crosses page
    // boundaries. Choose counting stats so every displayed number is exact.
    if (!fixture) {
      const values = () => page.locator('th[aria-sort="descending"]').first().evaluate(header =>
        Array.from(header.closest("table").tBodies[0].rows, row =>
          Number(row.cells[header.cellIndex].textContent.trim())));
      const first = await values();
      const beforePage = await count();
      const next = page.locator('.workspace-pagination a[href*="page=2"]').first();
      if (mobile) await next.tap();
      else await next.click();
      await page.waitForFunction(({ label, beforePage }) =>
        performance.getEntriesByName(label).length > beforePage, { label: navMark, beforePage });
      assert.equal(new URL(page.url()).searchParams.get("page"), "2");
      const both = [...first, ...await values()];
      assert.ok(first.length && both.length > first.length && both.every(Number.isFinite));
      assert.deepEqual(both, both.toSorted((a, b) => b - a), `Incorrect order across pages on ${route}`);
    }
    page.off("request", track);
    assert.deepEqual(requests, [], `Sort or pagination requested another page on ${route}`);
    assert.equal(queriesSince(start), 0, `Sort or pagination queried PostgreSQL on ${route}`);
  }

  async function follow(route, selector, expected, limit) {
    const start = records.length;
    const target = page.locator(selector).first();
    const previous = await count();
    const tab = route === "teams/directory" ? ".team-groups a" :
      route === "search" ? ".directory-search-form input[type=search]" : undefined;
    if (tab) await watchTab(page, tab);
    if (mobile) await target.tap();
    else await target.click();
    await measure(route, "NAV_CONTENT", previous);
    await page.locator(expected).first().waitFor();
    if (tab) {
      const value = await page.evaluate(() => window.tabReady);
      assert.ok(Number.isFinite(value) && value > 0, `Missing usable tab timing for ${route}`);
      record({ event: "web-vital", route, device, name: "TAB_CONTENT", value });
    }
    if (queriesSince(start) > (cold ? limit : 0)) failures.push(`Unexpected SQL loading ${route}`);
  }

  await open("games/directory", `/games?season=20252026&date=${date}`, ".slate-game", 1);
  await follow("games/detail", `a[href^='/games/${game}']`, ".game-detail h1", fixture ? 5 : 2);
  await follow("standings/directory", ".site-navigation a[href^='/standings']", ".standings-page", 2);
  await follow("teams/directory", ".site-navigation a[href^='/teams']", ".team-groups", 1);
  await follow("teams/profile", `.team-groups a[href^='/teams/${team}?']`, ".team-match", 4);
  await follow("players/directory", ".site-navigation a[href^='/players']", ".player-leaders a[href^='/players/']", 1);
  await follow("players/profile", ".player-leaders a[href^='/players/']", ".modern-player-identity", 2);
  await follow("search", ".site-navigation a[href^='/search']", "input[type=search]", 0);
  const previous = await count();
  const beforeSearch = records.length;
  await page.getByRole("searchbox").fill(fixture ? "Skater" : "McDavid");
  await measure("search", "SEARCH_CONTENT", previous);
  if (queriesSince(beforeSearch) !== 1) failures.push("Expected one database lookup for a submitted search");
  await page.locator('[aria-label="Player search results"] a').first().waitFor();
  await open("teams/lines", `/teams/${team}?season=20252026&view=lines`, ".mobile-detail-filters", 3);
  if (!fixture) {
    assert.equal(await page.locator("#team-lines tbody tr").count(), 50);
    const beforePage = records.length;
    const requests = () => page.evaluate(() => performance.getEntriesByType("resource")
      .filter(r => r.name.includes("_rsc=")).length);
    const initial = await requests();
    await follow("teams/lines", ".workspace-pagination a[href*='linePage=2']", "#team-lines tbody tr", 0);
    assert.equal(new URL(page.url()).searchParams.get("linePage"), "2");
    assert.equal(await requests(), initial, "Line pagination requested another page");
    assert.equal(queriesSince(beforePage), 0);
  }
  await open("analytics/directory", "/analytics?season=20252026&type=skaters", ".workspace-analytics-filters", 1);
  const beforeFilter = records.length;
  const beforeChange = await count();
  await page.locator('select[name="minimum"]').selectOption("100");
  await measure("analytics/filters", "NAV_CONTENT", beforeChange);
  if (queriesSince(beforeFilter)) failures.push("Workload filter repeated the ranking query");
  if (fixture) {
    await open("games/scheduled", "/games?season=20262027&date=2026-10-10", ".slate-game", 1);
    await follow("games/preview", "a[href^='/games/2026020001']", ".pregame", 2);
    await open("games/preview", "/games/2026020001", ".pregame", 0);
  }
  await sortColumn("players/skaters", "/players?season=20252026&view=basic&type=skaters", "goals", 1);
  const player = fixture ? "8470001" : "8478402";
  await sortColumn("players/game-log", `/players/${player}/games?season=20252026`, "points", 4);
  await sortColumn("teams/game-log", `/teams/${team}/games?season=20252026`, "shots", 1);
  if (!fixture) {
    // The synthetic dataset has no goalie appearances.
    await sortColumn("players/goalies", "/players?season=20252026&view=basic&type=goalies", "wins", 1);
    await sortColumn("players/goalie-log", "/players/8478872/games?season=20252026", "saves", 4);
  }
  await gamesJourney({ page, mobile, fixture, cold, date, open, record, records, queriesSince });
  await page.close();
}

// Use the same browser-side clock on builds with or without an immediate view.
// Keep NAV_CONTENT separate so an early field cannot hide a slow server response.
async function watchTab(page, selector) {
  await page.evaluate(selector => {
    window.tabReady = new Promise(resolve => {
      document.addEventListener("click", () => {
        const start = performance.now();
        function check() {
          if (performance.now() - start > 10_000) return resolve(null);
          const control = document.querySelector(selector);
          const box = control?.getBoundingClientRect();
          if (box?.width && box.height && box.top < innerHeight && box.bottom > 0 &&
              !control.matches(":disabled, [aria-disabled=true]")) {
            requestAnimationFrame(() => resolve(performance.now() - start));
          } else {
            requestAnimationFrame(check);
          }
        }
        requestAnimationFrame(check);
      }, { once: true, capture: true });
    });
  }, selector);
}
