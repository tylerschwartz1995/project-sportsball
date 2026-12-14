import { afterEach, expect, it, vi } from "vitest";
vi.mock("next/cache", () => ({ unstable_cache: (loader: (...args: unknown[]) => Promise<unknown>) => {
  const entries = new Map<string, Promise<unknown>>();
  return (...args: unknown[]) => {
    const key = JSON.stringify(args);
    if (!entries.has(key)) entries.set(key, loader(...args));
    return entries.get(key);
  };
} }));
import { archivedSeason, gameSeasonId, seasonRead, sharedRead } from "./shared-cache";
import { withReadContext } from "./read-context";

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("separates parameterized reads and identifies fills and hits in the calling route", async () => {
  vi.stubEnv("SPORTSBALL_READ_TELEMETRY", "1");
  const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
  const loader = vi.fn(async (id: number) => ({ id }));
  const read = sharedRead("test", loader);
  expect(await withReadContext("players/profile", () => read(1))).toEqual({ id: 1 });
  expect(await withReadContext("players/comparison", () => read(1))).toEqual({ id: 1 });
  expect(await read(2)).toEqual({ id: 2 });
  expect(loader).toHaveBeenCalledTimes(2);
  const logs = info.mock.calls.map(([line]) => JSON.parse(line));
  expect(logs.filter(log => log.event === "page-read")).toMatchObject([
    { route: "players/profile", cacheHits: 0, cacheFills: 1 },
    { route: "players/comparison", cacheHits: 1, cacheFills: 0 },
  ]);
  const entries = logs.filter(log => log.event === "data-cache-read");
  expect(entries[0]).toMatchObject({ status: "fill", route: "players/profile" });
  expect(entries[1]).toMatchObject({ status: "hit", route: "players/comparison" });
});


it("shares one pending request and releases it after completion", async () => {
  let resolve!: (value: number) => void;
  const loader = vi.fn(() => new Promise<number>(done => { resolve = done; }));
  const read = sharedRead("concurrent", loader);
  const first = read();
  const second = read();
  expect(second).toBe(first);
  resolve(42);
  expect(await first).toBe(42);
  const later = read();
  expect(later).not.toBe(first);
  expect(await later).toBe(42);
});

it("releases a failed pending request", async () => {
  const loader = vi.fn(async () => { throw new Error("read failed"); });
  const read = sharedRead("failure", loader);
  const first = read();
  expect(read()).toBe(first);
  await expect(first).rejects.toThrow("read failed");
  const later = read();
  expect(later).not.toBe(first);
  await expect(later).rejects.toThrow("read failed");
});

it("only extends completed seasons, including games, at the October UTC boundary", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-30T23:59:59Z"));
  expect(gameSeasonId(2025030123)).toBe(20252026);
  expect(archivedSeason(20252026)).toBe(false);
  expect(archivedSeason(20242025)).toBe(true);
  expect(archivedSeason(20262027)).toBe(false);
  expect(archivedSeason(20232025)).toBe(false);
  const loader = vi.fn(async (id: number) => id);
  const read = seasonRead("game", loader, gameSeasonId);
  await read(2025030123);
  await read(2025030123);
  vi.advanceTimersByTime(1_000);
  await read(2025030123);
  await read(2025030123);
  expect(loader).toHaveBeenCalledTimes(2);
});
