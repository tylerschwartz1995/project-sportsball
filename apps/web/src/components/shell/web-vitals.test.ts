import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportHook = vi.hoisted(() => vi.fn());
vi.mock("next/web-vitals", () => ({ useReportWebVitals: reportHook }));

describe("best-effort web vitals delivery", () => {
  beforeEach(() => {
    vi.resetModules();
    reportHook.mockReset();
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE", "1");
    vi.stubGlobal("window", Object.assign(new EventTarget(), {
      location: { pathname: "/teams/26", search: "?secret=private" }, innerWidth: 1100,
    }));
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("falls back to fetch when the browser refuses to queue a beacon", async () => {
    const sendBeacon = vi.fn().mockReturnValue(false);
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("navigator", { sendBeacon });
    vi.stubGlobal("fetch", fetch);
    const { WebVitals } = await import("./web-vitals");
    WebVitals();
    reportHook.mock.calls[0][0]({ id: "x", name: "LCP", value: 10 });
    expect(sendBeacon).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(sendBeacon).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1].body).not.toContain("private");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ path: "/teams/[id]" });
  });

  it("handles a rejected fallback request", async () => {
    vi.stubGlobal("navigator", {});
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetch);
    const { WebVitals } = await import("./web-vitals");
    WebVitals();
    reportHook.mock.calls[0][0]({ id: "x", name: "LCP", value: 10 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("batches bursts into one authenticated request and drains pending metrics on pagehide", async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { sendBeacon });
    const { WebVitals } = await import("./web-vitals");
    WebVitals();
    const deliver = reportHook.mock.calls[0][0];
    for (const name of ["TTFB", "FCP", "LCP", "CLS"]) deliver({ id: "private", name, value: 10 });
    expect(sendBeacon).toHaveBeenCalledOnce();
    const batch = JSON.parse(sendBeacon.mock.calls[0][1]);
    expect(batch).toHaveLength(4);
    expect(batch[0]).toMatchObject({ name: "TTFB", device: "desktop", path: "/teams/[id]" });
    expect(JSON.stringify(batch)).not.toContain("private");
    deliver({ id: "private", name: "INP", value: 12 });
    window.dispatchEvent(new Event("pagehide"));
    expect(sendBeacon).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(2000);
    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });
});
