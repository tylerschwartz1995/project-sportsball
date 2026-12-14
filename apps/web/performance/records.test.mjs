import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mergeRecords, readRecords } from "./records.mjs";

const recordedAt = "2026-01-01T00:00:00.500Z";
const event = {
  event: "web-vital", name: "NAV_CONTENT", value: 43.6, device: "desktop",
  path: "/teams/901?secret=private", routeView: "skaters", routePhase: "regular",
  id: "private", cookie: "private", extra: "</script><script>private()</script>",
};

describe("offline performance history", () => {
  it("keeps connection timings without recording a database address or arbitrary location", () => {
    const sample = {
      event: "session-check", route: "home", recordedAt, activity: "pause", durationMs: 90,
      poolWaitMs: 12.3, heldMs: 70, checkouts: 2, newConnections: 1, sessionRegion: "pdx1",
      database: "private", query: "private", token: "private",
    };
    const rows = readRecords(JSON.stringify([
      sample, { ...sample, sessionRegion: "private", newConnections: 3, poolWaitMs: -1, heldMs: "private" },
      { ...sample, checkouts: 1.5, sessionRegion: "other" },
    ]), true);
    expect(rows[0]).toMatchObject({ poolWaitMs: 12.3, heldMs: 70, checkouts: 2, newConnections: 1, sessionRegion: "pdx1" });
    expect(rows[1]).toEqual({ source: "production", recordedAt, run: "2026-01-01", route: "home",
      event: "session-check", activity: "pause", durationMs: 90 });
    expect(rows[2]).not.toHaveProperty("checkouts");
    expect(JSON.stringify(rows)).not.toContain("private");
    expect(readRecords(JSON.stringify(rows))).toEqual(rows);
  });

  it("keeps game actions and instance activity finite across dashboard refreshes", () => {
    const sample = { ...event, path: "/games/9876543", recordedAt, previewMs: 20, gameStep: "open" };
    const check = { event: "session-check", recordedAt, route: "home", activity: "first", durationMs: 79 };
    const rows = readRecords(JSON.stringify([
      sample, check, { ...sample, gameStep: "private" }, { ...check, activity: "private" },
    ]), true);
    expect(rows[0]).toMatchObject({ route: "games/detail", value: 43.6, gameStep: "open", previewMs: 20 });
    expect(rows[1]).toMatchObject({ activity: "first", durationMs: 79 });
    expect(JSON.stringify(rows)).not.toMatch(/private|9876543/);
    expect(readRecords(JSON.stringify(rows))).toEqual(rows);
    const benchmark = { ...sample, run: recordedAt, name: "GAME_CONTENT", route: "games/repeat-box-score" };
    expect(readRecords(JSON.stringify(benchmark), true)).toEqual([]);
    expect(readRecords(JSON.stringify({ ...benchmark, source: "archive" }))).toMatchObject([
      { route: "games/repeat-box-score", name: "GAME_CONTENT" },
    ]);
  });

  it("reduces connector and CLI log formats to the same anonymous observations", () => {
    const raw = JSON.stringify(event);
    const envelope = JSON.stringify({ timestamp: Date.parse(recordedAt), message: raw, requestId: "private" });
    const markdown = "### " + recordedAt + " GET /teams/901\n    " + raw;
    const rows = mergeRecords(readRecords(envelope, true), readRecords(markdown, true));
    expect(rows).toEqual([{
      source: "production", run: "2026-01-01", recordedAt, event: "web-vital", name: "NAV_CONTENT",
      value: 43.6, route: "teams/profile", device: "desktop", routeView: "skaters", routePhase: "regular",
    }]);
    expect(readRecords(JSON.stringify(rows))).toEqual(rows);
  });

  it("keeps sorting samples separate from page visits and production logs", () => {
    const sort = { ...event, recordedAt, run: recordedAt, name: "SORT_CONTENT", route: "players/skaters" };
    for (const source of ["archive", "fixture"]) {
      const rows = readRecords(JSON.stringify({ ...sort, source }));
      expect(rows).toMatchObject([{ source, name: "SORT_CONTENT", route: "players/skaters", value: 43.6 }]);
      expect(JSON.stringify(rows)).not.toContain("private");
    }
    expect(readRecords(JSON.stringify(sort), true)).toEqual([]);
  });

  it("ignores misleading or malformed input and keeps unknown database calls anonymous", () => {
    const valid = { ...event, recordedAt };
    const invalid = [
      {}, { event: { toString: "value" } }, { ...valid, path: "/private" },
      { ...valid, value: -1 }, { ...valid, value: "private" }, { ...valid, name: "private" },
      { ...valid, source: "fixture" }, { ...valid, source: "archive" }, { ...valid, recordedAt: "private" },
    ];
    expect(readRecords(invalid.map(item => JSON.stringify(item)).join("\n"), true)).toEqual([]);
    const rows = readRecords(JSON.stringify([
      { ...valid, routePhase: "private" },
      { recordedAt, event: "slow-database-query", durationMs: 1234, route: "private", query: "private" },
    ]), true);
    expect(rows).toHaveLength(2);
    expect(rows[1].route).toEqual("unknown");
    expect(JSON.stringify(rows)).not.toContain("private");
    expect(readRecords(JSON.stringify(valid))).toEqual([]);
  });

  it("stores only whitelisted fields, keeps runs separate and pins the embedded script", () => {
    const home = mkdtempSync(join(tmpdir(), "sportsball-report-"));
    try {
      const directory = join(home, ".sportsball", "performance");
      const run = (items, args = []) => execFileSync(process.execPath, [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "performance/report.mjs", ...args, "-",
      ], { input: JSON.stringify(items), env: { HOME: home }, encoding: "utf8" });
      run([{ ...event, recordedAt, run: recordedAt, source: "fixture" }]);
      run([{ ...event, recordedAt }], ["--production"]);
      expect(run([{ ...event, recordedAt }], ["--production"])).toContain("0 new measurements");
      const html = readFileSync(join(directory, "index.html"), "utf8");
      const history = readFileSync(join(directory, "history.jsonl"), "utf8");
      expect(readRecords(history).map(row => row.source).sort()).toEqual(["fixture", "production"]);
      expect(history).not.toMatch(/private|901|cookie|secret|script/);
      const js = html.match(/<script>([\s\S]+)<\/script>/)[1];
      const sha = createHash("sha256").update(js).digest("base64");
      expect(html).toContain("script-src 'sha256-" + sha + "'");
      expect(html).toContain("connect-src 'none'");
      expect(html).not.toContain("private()");
      for (const file of [directory, join(directory, "index.html"), join(directory, "history.jsonl")]) {
        expect(statSync(file).mode & 0o077).toBe(0);
      }
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
