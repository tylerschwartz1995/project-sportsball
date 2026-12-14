import { createElement, Suspense } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderPage } from "./route-loading";

const request = vi.hoisted(() => ({ destination: "document" }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "sec-fetch-dest": request.destination }),
}));

const view = (title: string) => createElement("main", null, title);

beforeEach(() => {
  request.destination = "document";
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

it("returns immediately when the initial document is ready and propagates loader errors", async () => {
  const result = await renderPage(Promise.resolve("Games"), view);
  expect(result.type).toBe("main");
  expect(vi.getTimerCount()).toBe(0);
  await expect(renderPage(Promise.reject(new Error("missing")), view)).rejects.toThrow("missing");
  expect(vi.getTimerCount()).toBe(0);
});

it("streams a slow document once and keeps the original read", async () => {
  let finish!: (title: string) => void;
  const reading = new Promise<string>(resolve => { finish = resolve; });
  const page = renderPage(reading, view);
  await vi.advanceTimersByTimeAsync(121);
  const result = await page;
  expect(result.type).toBe(Suspense);
  finish("Teams");
  const { children } = result.props as { children: Promise<ReturnType<typeof view>> };
  expect((await children).type).toBe("main");
  expect(vi.getTimerCount()).toBe(0);
});

it("leaves client navigation feedback to the persistent progress indicator", async () => {
  request.destination = "empty";
  let finish!: (title: string) => void;
  const page = renderPage(new Promise<string>(resolve => { finish = resolve; }), view);
  await vi.advanceTimersByTimeAsync(500);
  finish("Players");
  expect((await page).type).toBe("main");
});
