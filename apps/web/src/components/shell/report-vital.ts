import { performancePath, performanceRouteContext } from "@/lib/performance-route-context";

const rate = Number(process.env.NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE ?? "0.1");
const sampled = Math.random() < (Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0.1);

export function reportVital(
  metric: {
    name: string;
    value: number;
    rating?: string;
    navigationType?: string;
    renderMs?: number;
    responseMs?: number;
    sessionMs?: number;
    debounceMs?: number;
  },
  pathname: string,
  search: string,
) {
  const path = performancePath(pathname);
  if (!sampled || !path) return;
  const body = JSON.stringify({
    ...metric, path,
    device: window.innerWidth <= 767 ? "mobile" : "desktop",
    ...performanceRouteContext(new URLSearchParams(search)),
  });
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
