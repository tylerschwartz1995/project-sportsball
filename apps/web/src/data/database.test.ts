import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";

const poolQueryMock = vi.hoisted(() => vi.fn());
const releaseMock = vi.hoisted(() => vi.fn());
const optionsMock = vi.hoisted(() => vi.fn());

vi.mock("pg", () => ({
  Pool: class extends EventEmitter {
    constructor(options: unknown) { super(); optionsMock(options); }
    query = poolQueryMock;
    connect = vi.fn(async () => ({ query: poolQueryMock, release: releaseMock }));
    end = vi.fn();
  },
}));

import { withReadContext } from "./read-context";
import { closeDatabasePool, query } from "@/data/database";

describe("database query telemetry", () => {
  beforeEach(async () => {
    await closeDatabasePool();
    poolQueryMock.mockReset();
    releaseMock.mockClear();
    vi.restoreAllMocks();
    process.env.SPORTSBALL_WEB_DATABASE_URL = "postgresql://test:test@localhost/test";
    process.env.SPORTSBALL_SLOW_QUERY_MS = "0";
  });

  it("handles idle connection errors without exposing details or blocking later reads", async () => {
    poolQueryMock.mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await query("SELECT 1");
    const pool = (globalThis as typeof globalThis & { sportsballPool?: EventEmitter }).sportsballPool;
    expect(pool).toBeDefined();
    expect(() => pool!.emit("error", new Error("private connection details"))).not.toThrow();
    expect(warn).toHaveBeenCalledWith(JSON.stringify({ event: "database-pool-error" }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private");
    await expect(query("SELECT 1")).resolves.toEqual([{ id: 1 }]);
  });

  it("isolates overlapping request summaries and separates pool wait from execution", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    poolQueryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    vi.stubEnv("SPORTSBALL_READ_TELEMETRY", "1");
    try {
      await Promise.all([
        withReadContext("games/detail", () => Promise.all([query("SELECT 1"), query("SELECT 2")])),
        withReadContext("players/profile", () => query("SELECT 3")),
      ]);
      const logs = info.mock.calls.map(([line]) => JSON.parse(line));
      expect(logs).toEqual(expect.arrayContaining([
        expect.objectContaining({ route: "games/detail", queries: 2, maxPoolWaitMs: expect.any(Number), maxExecutionMs: expect.any(Number) }),
        expect.objectContaining({ route: "players/profile", queries: 1, maxQueued: 0 }),
      ]));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("logs slow-query metadata without SQL values", async () => {
    poolQueryMock.mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(query("SELECT id FROM players WHERE nhl_id = $1", [8478402]))
      .resolves.toEqual([{ id: 1 }]);

    const logged = String(warn.mock.calls[0]?.[0]);
    expect(JSON.parse(logged)).toMatchObject({
      event: "slow-database-query",
      rowCount: 1,
      operation: "SELECT",
    });
    expect(releaseMock).toHaveBeenCalledOnce();
    expect(optionsMock).toHaveBeenLastCalledWith(expect.objectContaining({ statement_timeout: 10_000 }));
    expect(JSON.parse(logged)).toMatchObject({ poolWaitMs: expect.any(Number), executionMs: expect.any(Number) });
    expect(logged).not.toContain("8478402");
    expect(logged).not.toContain("players WHERE");
  });

  it("logs failed-query metadata and rethrows the original error", async () => {
    const error = new Error("database unavailable");
    poolQueryMock.mockRejectedValue(error);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(query("SELECT 1")).rejects.toBe(error);
    expect(releaseMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toMatchObject({
      event: "database-query-error",
      rowCount: null,
      operation: "SELECT",
    });
  });
});
