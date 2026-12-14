// Run the production build on loopback with its own empty data cache.
// Record real clicks through resolved content, including rendering and hydration.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, cpSync, symlinkSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const fixture = process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS === "1";
const database = new URL(process.env.SPORTSBALL_WEB_DATABASE_URL ?? "postgresql://localhost");
if (!["localhost", "127.0.0.1"].includes(database.hostname) ||
    (fixture ? !database.pathname.endsWith("_test") :
      process.env.SPORTSBALL_RUN_WEB_DATABASE_TESTS !== "1" || database.pathname !== "/sportsball")) {
  throw new Error("Choose a local fixture or archive database as described in the web README.");
}
const port = 3186;
const origin = `http://127.0.0.1:${port}`;
const date = fixture ? "2025-10-10" : "2025-10-07";
const game = fixture ? "2025020001" : "2025020003";
const team = fixture ? "59" : "10";
const rounds = 3;
const records = [];
const failures = [];
const run = new Date().toISOString();
const source = fixture ? "fixture" : "archive";
function record(event) {
  records.push({ ...event, source, run, recordedAt: new Date().toISOString() });
}

const directory = mkdtempSync(join(tmpdir(), "sportsball-test-"));
let browser;
let server;
try {
  symlinkSync(resolve("node_modules"), join(directory, "node_modules"), "dir");
  for (const path of ["public", "next.config.ts", "navigation-assets.generated.json", "package.json", ".next"]) {
    cpSync(path, join(directory, path), {
      recursive: true,
      verbatimSymlinks: true,
      filter: file => !/^\.next\/(dev|cache|trace|diagnostics|build)(\/|$)/.test(file),
    });
  }
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start",
    "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: directory,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SPORTSBALL_WEB_DATABASE_URL: database.href,
      SPORTSBALL_READ_TELEMETRY: "1",
      SPORTSBALL_WEB_POOL_MAX: "2",
    },
  });
  for (const input of [server.stdout, server.stderr]) {
    createInterface({ input }).on("line", line => {
      if (line.startsWith("{")) {
        const entry = JSON.parse(line);
        if (["database-query", "slow-database-query", "database-query-error", "data-cache-read", "page-read"].includes(entry.event)) record(entry);
      } else if (input === server.stderr) console.error(line);
    });
  }
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null || i === 99) throw new Error("Could not start isolated server on port 3186");
    if (await fetch(origin + "/login").then(r => r.ok, () => false)) break;
    await delay(100);
  }
  browser = await chromium.launch();
  for (const device of ["desktop", "mobile"]) {
    for (let i = 0; i < rounds; i++) await journey(device);
  }
  for (const device of ["desktop", "mobile"]) {
    const timings = records.filter(r => r.device === device && r.name === "NAV_CONTENT");
    for (const route of new Set(timings.map(r => r.route))) {
      const values = timings.filter(r => r.route === route).map(r => r.value).sort((a,b) => a-b);
      const median = values[Math.floor(values.length/2)];
      console.log(`${device} ${route} · ${median} ms median (${values.join(", ")})`);
      if (median > (device === "mobile" ? 1500 : 900)) failures.push(`Slow ${device} navigation to ${route}`);
    }
  }
  if (records.some(r => r.event === "database-query-error")) failures.push("Database read failed");
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
  rmSync(directory, { recursive: true, force: true });
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/performance.jsonl", records.map(r => JSON.stringify(r)).join("\n") + "\n");
}

async function journey(device) {
  const mobile = device === "mobile";
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: mobile, hasTouch: mobile,
  });
  page.setDefaultTimeout(10_000);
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

  async function open(route, path, selector) {
    const start = records.length;
    const response = await page.goto(origin + path, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    await page.locator(selector).first().waitFor();
    const info = await page.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      return {
        requests: resources.filter(r => r.name.includes("_rsc=")).length,
        nodes: document.querySelectorAll("*").length,
        bytes: performance.getEntriesByType("navigation")[0].encodedBodySize,
      };
    });
    const queries = records.slice(start).filter(r => r.fingerprint).length;
    record({ event: "page-budget", route, device, queries, ...info });
    console.log(`${device} ${route} · ${queries} SQL · ${info.requests} background · ${info.nodes} nodes · ${info.bytes} bytes`);
  }

  async function follow(route, selector, expected) {
    const target = page.locator(selector).first();
    const count = await page.evaluate(() => performance.getEntriesByName("sportsball-navigation-content").length);
    if (mobile) await target.tap();
    else await target.click();
    await page.waitForFunction(previous =>
      performance.getEntriesByName("sportsball-navigation-content").length > previous, count);
    await page.locator(expected).first().waitFor();
    const value = await page.evaluate(() =>
      Math.round(performance.getEntriesByName("sportsball-navigation-content").at(-1).duration));
    record({ event: "web-vital", name: "NAV_CONTENT", route, device, value });
  }

  await open("games/directory", `/games?season=20252026&date=${date}`, ".slate-game");
  await follow("games/detail", `a[href^='/games/${game}']`, ".game-detail h1");
  await follow("standings/directory", ".site-navigation a[href^='/standings']", ".standings-page");
  await follow("teams/directory", ".site-navigation a[href^='/teams']", ".team-groups");
  await follow("teams/profile", `.team-groups a[href^='/teams/${team}?']`, ".team-match");
  await follow("players/directory", ".site-navigation a[href^='/players']", "a[href^='/players/']");
  await follow("players/profile", "a[href^='/players/']", ".modern-player-identity");
  await follow("search", ".site-navigation a[href^='/search']", "input[type=search]");
  await page.evaluate(() => document.addEventListener("input", () => performance.mark("typing"), { once: true }));
  await page.getByRole("searchbox").fill(fixture ? "Skater" : "McDavid");
  await page.locator('[aria-label="Player search results"] a').first().waitFor();
  const search = await page.evaluate(() => Math.round(performance.now() - performance.getEntriesByName("typing")[0].startTime));
  record({ event: "web-vital", route: "search", name: "SEARCH_CONTENT", device, value: search });
  await open("teams/lines", `/teams/${team}?season=20252026&view=lines`, ".mobile-detail-filters");
  await open("analytics/directory", "/analytics?season=20252026&type=skaters", ".workspace-analytics-filters");
  await page.close();
}
