import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { refresh, status } from "./refresh.mjs";
import { readRecords } from "./records.mjs";

const scope = "example-team";
const project = { name: "sportsball", id: "prj_Sportsball", owner: { slug: scope } };
const now = () => Date.parse("2026-01-02T00:15:00Z");
const event = { event: "page-read", route: "teams/profile", durationMs: 43, private: "unwanted" };
const message = JSON.stringify(event);
const request = {
  timestamp: now() - 30 * 60000, environment: "production", projectId: project.id,
  requestPath: "/teams/123?secret=unwanted", domain: "unwanted", message,
  logs: [{ message }, { message: JSON.stringify({ event: "session-check", route: "teams/profile", durationMs: 12 }) }],
};
const success = data => ({ status: 0, stdout: JSON.stringify(data) });

function runner(overrides = {}) {
  const calls = [];
  const run = args => {
    calls.push(args);
    return {
      login: success({}), whoami: success({ username: "unwanted" }), project: success(project),
      logs: success(request), ...overrides,
    }[args[0]];
  };
  return { calls, run };
}

describe("on-demand performance refresh", () => {
  let home, history, report;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "sportsball-refresh-"));
    const base = join(home, ".sportsball", "performance");
    history = join(base, "history.jsonl");
    report = join(base, "index.html");
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it("requires an explicit login action and verifies the project before reading any logs", () => {
    const loggedOut = runner({ whoami: { status: 1, stdout: '{"loggedIn":false}' } });
    expect(refresh({ home, scope, run: loggedOut.run, now })).toBe(status.signIn);
    expect(loggedOut.calls.map(call => call[0])).toEqual(["whoami"]);
    const mismatch = runner({ project: success({ ...project, owner: { slug: "wrong" } }) });
    expect(refresh({ home, scope, run: mismatch.run, now })).toBe(status.wrongProject);
    expect(mismatch.calls.map(call => call[0])).toEqual(["whoami", "project"]);
    expect(refresh({ home, scope: "--help", run: mismatch.run, now })).toBe(status.wrongProject);
    expect(existsSync(report)).toBe(false);
    const connected = runner();
    expect(refresh({ home, scope, run: connected.run, login: true, now })).toBe(status.ok);
    expect(connected.calls.map(call => call[0])).toEqual(["login", "whoami", "project", "logs"]);
    expect(connected.calls.at(-1)).toEqual(["logs", "--deployment", "sportsball-iota.vercel.app",
      "--project", project.id, "--scope", scope, "--non-interactive", "--environment", "production",
      "--since", "55m", "--limit", "500", "--json"]);
  });

  it("retains a deduplicated time window across midnight without any raw CLI data", () => {
    const second = { ...request, timestamp: now() - 60_000 };
    const lines = [request, second, { ...request, environment: "preview", timestamp: now() },
      { ...request, timestamp: now() - 3600000 }].map(x => JSON.stringify(x));
    const { run } = runner({ logs: { status: 0, stdout: lines.join("\n") } });
    for (let i = 0; i < 2; i++) expect(refresh({ home, scope, run, now })).toBe(status.ok);
    const saved = readFileSync(history, "utf8");
    expect(readRecords(saved).map(row => row.run)).toEqual(["2026-01-01", "2026-01-01", "2026-01-02", "2026-01-02"]);
    const html = readFileSync(report, "utf8");
    expect(saved + html).not.toMatch(/unwanted|example-team|prj_Sportsball|teams\/123/);
    expect(html).toContain('"indices":[0,1,2,3]');
    expect(html).toContain("connect-src 'none'");
    expect(refresh({ home, scope, run: runner().run, now })).toBe(status.ok);
    expect(readFileSync(report, "utf8")).toContain('"indices":[0,1]');
    expect(readFileSync(history, "utf8")).toBe(saved);
  });

  it("preserves the saved report after empty, corrupt, mismatched or failed responses", () => {
    expect(refresh({ home, scope, run: runner().run, now })).toBe(status.ok);
    const prior = [history, report].map(path => readFileSync(path, "utf8"));
    for (const [logs, expected] of [
      [{ status: 0, stdout: "" }, status.noData],
      [success({ ...request, timestamp: now() + 60_000 }), status.noData],
      [success({ ...request, environment: "preview" }), status.noData],
      [success({ ...request, projectId: "prj_Other" }), status.wrongProject],
      [{ status: 0, stdout: JSON.stringify(request) + "\n{" }, status.failed],
      [{ status: 1, stdout: JSON.stringify(request) }, status.failed],
      [success({ type: "deployment_error" }), status.failed],
    ]) {
      const { run } = runner({ logs });
      expect(refresh({ home, scope, run, now })).toEqual(expected);
      expect([history, report].map(path => readFileSync(path, "utf8"))).toEqual(prior);
    }
  });

  it("never imports release trials as live telemetry", () => {
    const row = { event: "browser-check", source: "check", route: "teams/profile", trial: 1,
      run: now(), value: 100, recordedAt: now(), device: "desktop" };
    expect(readRecords(JSON.stringify(row), true)).toEqual([]);
    expect(readRecords(JSON.stringify({ ...row, trial: -1 }))).toEqual([]);
    expect(readRecords(JSON.stringify({ ...row, trial: "unwanted" }))).toEqual([]);
    expect(readRecords(JSON.stringify(row))).toHaveLength(1);
  });
});
