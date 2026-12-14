import { performancePath, performanceRouteContext } from "@/lib/performance-route-context";

const rate = Number(process.env.NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE ?? "0.1");
const sampled = Math.random() < (Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0.1);

// Each beacon requires a normal session check. Combine bursts of document
// vitals and fast clicks, retaining no history, identifiers or URL strings.
const queue: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const body = queue.length === 1 ? queue[0] : "[" + queue.join(",") + "]";
  queue.length = 0;
  try {
    if (navigator.sendBeacon?.("/api/web-vitals", body)) return;
    void fetch("/api/web-vitals", {
      method: "POST", body, keepalive: true,
      headers: { "Content-Type": "application/json" },
    }).catch(() => undefined);
  } catch {
    // Telemetry is optional even if the browser blocks delivery.
  }
}

function onVisibilityChange() {
  if (document.visibilityState === "hidden") flush();
}

if (sampled && typeof document !== "undefined") {
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", flush);
}

export function reportVital(
  metric: {
    name: string;
    value: number;
    rating?: string;
    navigationType?: string;
    renderMs?: number;
    responseMs?: number;
    sessionMs?: number;
    previewMs?: number;
    gameStep?: string;
    debounceMs?: number;
  },
  pathname: string,
  search: string,
) {
  const path = performancePath(pathname);
  if (!sampled || !path) return;
  queue.push(JSON.stringify({
    ...metric, path,
    device: window.innerWidth <= 767 ? "mobile" : "desktop",
    ...performanceRouteContext(new URLSearchParams(search)),
  }));
  // Four finite-label observations fit the existing 2 KiB request limit.
  if (queue.length >= 4 || document.visibilityState === "hidden") flush();
  else timer ??= setTimeout(flush, 2_000);
}
