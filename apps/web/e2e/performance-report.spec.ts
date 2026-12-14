import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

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
    { ...reading, value: 30, route: "players/directory" },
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
  expect(failures).toEqual([]);
});
