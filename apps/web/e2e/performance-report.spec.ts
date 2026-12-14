import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

test("Games compares matching visits and separates session gaps from page timings", async ({ page }, testInfo) => {
  const home = testInfo.outputPath("home");
  const times = [1, 2, 3].map(hour => `2026-11-01T0${hour}:00:00Z`);
  const sample = {
    source: "archive", event: "web-vital", device: "desktop", route: "games/game-flow", name: "GAME_CONTENT",
  };
  const input = [
    { ...sample, run: times[0], recordedAt: times[0], value: 520 },
    { ...sample, run: times[1], recordedAt: times[1], name: "PAGE_CONTENT", value: 80 },
    { ...sample, run: times[2], recordedAt: times[2], value: 130 },
    { ...sample, source: "production", recordedAt: times[2], route: "games/detail",
      name: "NAV_CONTENT", gameStep: "open", value: 230, previewMs: 19 },
    { source: "production", event: "session-check", recordedAt: times[2], route: "home",
      activity: "idle", durationMs: 1100 },
    { source: "production", event: "session-check", recordedAt: times[2], route: "home",
      activity: "pause", durationMs: 75, poolWaitMs: 4, heldMs: 67, checkouts: 1, newConnections: 0, sessionRegion: "pdx1" },
  ];
  execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "performance/report.mjs", "-"], {
    input: JSON.stringify(input), env: { HOME: home, NODE_ENV: "test" },
  });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(join(home, ".sportsball", "performance", "index.html")).href + "#games");
  await expect(page.getByLabel("Measurement")).toHaveValue("GAME_CONTENT");
  const rows = page.locator("#latencies tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Game Flow");
  await expect(rows).toContainText("-75%");
  await page.getByLabel("Source").selectOption("production");
  await expect(rows.filter({ hasText: "First scoreboard" })).toContainText("19 ms");
  await expect(rows.filter({ hasText: "First game details" })).toContainText("230 ms");
  await expect(page.getByRole("table", { name: "Session checks after inactivity" })).toContainText("5 minutes or more");
  const sessions = page.getByRole("table", { name: "Session database connections" });
  await expect(sessions).toContainText("100%");
  await expect(sessions).toContainText("67 ms");
  await expect(sessions).not.toContainText("5 minutes or more");
  await expect(page.getByText(/1 of 1 checks with a known region ran in Oregon/)).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("the local performance report works offline with separate sources and no app route", async ({ page }, testInfo) => {
  for (const url of [
    "/performance", "/performance/index.html", "/performance/dashboard.html",
    "/performance/history.jsonl", "/api/performance",
  ]) {
    expect((await page.request.get(url)).status(), url).toBe(404);
  }
  expect((await page.request.get("/api/web-vitals")).status()).toBe(405);
  const home = testInfo.outputPath("home");
  const recordedAt = "2026-11-01T02:00:00Z";
  const prior = "2026-11-01T01:00:00Z";
  const reading = {
    recordedAt, source: "fixture", run: recordedAt, device: "desktop", event: "web-vital",
    name: "NAV_CONTENT", value: 50, route: "teams/directory",
  };
  const input = [
    reading, { ...reading, run: prior, recordedAt: prior, value: 100 },
    { ...reading, name: "TAB_CONTENT", value: 20 },
    { ...reading, name: "TAB_CONTENT", run: prior, recordedAt: prior, value: 80 },
    { ...reading, value: 30, route: "players/directory" },
    { ...reading, name: "SORT_CONTENT", route: "players/skaters", value: 25 },
    { ...reading, name: "SORT_CONTENT", route: "players/skaters", run: prior, recordedAt: prior, value: 100 },
    { ...reading, device: "mobile", value: 150 },
    { source: "fixture", run: recordedAt, recordedAt, device: "desktop",
      event: "page-budget", route: "teams/directory", nodes: 750, bytes: 12500, requests: 0 },
    { source: "fixture", run: prior, recordedAt: prior, device: "desktop",
      event: "page-budget", route: "teams/directory", nodes: 1500, bytes: 25000, requests: 12 },
    { source: "production", event: "slow-database-query", durationMs: 540,
      route: "games/detail", poolWaitMs: 510, executionMs: 30, recordedAt },
  ];
  execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "performance/report.mjs", "-"], {
    input: JSON.stringify(input), env: { HOME: home, NODE_ENV: "test" },
  });
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("request", r => { if (!r.url().startsWith("file:")) failures.push(r.url()); });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(join(home, ".sportsball", "performance", "index.html")).href);
  await expect(page.locator("#latencies tbody tr").first()).toContainText("Teams");
  await expect(page.locator("#latencies tbody tr").first()).toContainText("-50%");
  await page.locator("#latencies").getByRole("button", { name: "Destination" }).click();
  await expect(page.locator("#latencies tbody tr").first()).toContainText("Players");
  await page.getByLabel("Measurement").selectOption("TAB_CONTENT");
  await expect(page.locator("#latencies tbody tr")).toHaveCount(1);
  await expect(page.locator("#latencies tbody tr")).toContainText("-75%");
  await page.getByLabel("Measurement").selectOption("SORT_CONTENT");
  await expect(page.locator("#latencies tbody tr")).toContainText("Skater stats");
  await expect(page.locator("#latencies tbody tr")).toContainText("-75%");
  await page.getByLabel("Measurement").selectOption("requests");
  await expect(page.locator("#latencies tbody tr").first()).toContainText("-100%");
  await page.getByLabel("Measurement").selectOption("nodes");
  await expect(page.locator("#latencies tbody tr").first()).toContainText("750");
  await page.getByLabel("Device").selectOption("mobile");
  await expect(page.locator("#summary")).toContainText("150 ms");
  await page.getByLabel("Source").selectOption("production");
  await expect(page.locator("#notice")).toContainText("only includes slow database calls");
  await expect(page.locator("#summary")).toContainText("510 ms");
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  await page.goto(pathToFileURL(join(home, ".sportsball", "performance", "index.html")).href + "#sorting");
  await page.reload();
  await expect(page.getByLabel("Measurement")).toHaveValue("SORT_CONTENT");
  await expect(page.locator("#latencies tbody tr")).toContainText("Skater stats");
  expect(failures).toEqual([]);
});

test("refresh opens the current release separately from past days and timed browser checks", async ({ page }, testInfo) => {
  const home = testInfo.outputPath("home");
  const earlier = "2026-11-01T01:00:00Z", current = "2026-11-01T02:00:00Z";
  const step = { source: "check", event: "browser-check", route: "games/detail",
    value: 400, trial: 1, device: "desktop" };
  const read = { source: "production", event: "page-read", route: "games/detail", durationMs: 80 };
  const data = [[
    { ...step, recordedAt: earlier, run: earlier },
    { ...step, recordedAt: current, run: current, value: 200 },
    { ...step, recordedAt: current, run: current, value: 300, device: "mobile" },
    { ...step, recordedAt: current, run: current, trial: 2, value: 900 },
    { ...step, recordedAt: current, run: current, trial: 2, event: "incomplete-check" },
    { ...read, recordedAt: earlier, durationMs: 500 },
  ], [{ ...read, recordedAt: current }]];
  execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", `
    import { readFileSync } from "node:fs";
    import { readRecords } from "./performance/records.mjs";
    import { updateReport } from "./performance/report.mjs";
    const [past, latest] = JSON.parse(readFileSync(0, "utf8"));
    updateReport([readRecords(JSON.stringify(past))]);
    updateReport([readRecords(JSON.stringify(latest))], {checkedAt: latest[0].recordedAt, limited: true});
  `], { input: JSON.stringify(data), env: { HOME: home, NODE_ENV: "test" } });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(join(home, ".sportsball", "performance", "index.html")).href);
  await expect(page.getByLabel("Source")).toHaveValue("production");
  await expect(page.getByLabel("Run or day")).toHaveValue("recent");
  await expect(page.locator("#notice")).toContainText("500-request limit");
  await expect(page.locator("#summary")).toContainText("80 ms");
  await expect(page.locator("#latencies")).not.toContainText("500 ms");
  await page.getByLabel("Run or day").selectOption("2026-11-01");
  await expect(page.locator("#summary")).toContainText("290 ms");
  await page.getByLabel("Source").selectOption("check");
  await expect(page.locator("#summary")).toContainText("200 ms");
  await expect(page.locator("#summary")).toContainText("400 ms");
  await expect(page.locator("#summary")).toContainText("-50%");
  await expect(page.locator("#summary")).toContainText("Interrupted1");
  await expect(page.locator("#latencies tbody tr").first()).toContainText("-50%");
  await page.getByLabel("Device").selectOption("");
  await expect(page.locator("#summary")).toContainText("250 ms");
  await expect(page.locator("#summary")).toContainText("2 samples");
  await expect(page.locator("#latencies")).not.toContainText("900 ms");
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});
