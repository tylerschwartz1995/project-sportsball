import { validRouteContext, performancePath, performanceRoute } from "@/lib/performance-route-context";

const METRIC_NAMES = new Set(["TTFB", "FCP", "LCP", "FID", "CLS", "INP", "NAV_CONTENT", "PAGE_CONTENT", "SEARCH_CONTENT"]);
const RATINGS = new Set(["good", "needs-improvement", "poor"]);
const MAX_BODY_BYTES = 2_048;

type WebVitalPayload = {
  device?: string;
  responseMs?: number;
  renderMs?: number;
  sessionMs?: number;
  previewMs?: number;
  gameStep?: string;
  debounceMs?: number;
  name: string;
  value: number;
  rating?: string;
  navigationType?: string;
  path: string;
  routeView?: string;
  routeSubView?: string;
  routePhase?: string;
};

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let payload: unknown;
  try {
    // Content-Length is optional and untrusted; bound the actual stream too.
    const reader = request.body?.getReader();
    if (!reader) return Response.json({ error: "Invalid JSON." }, { status: 400 });
    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > MAX_BODY_BYTES) {
          void reader.cancel().catch(() => undefined);
          return new Response(null, { status: 413 });
        }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const metrics = Array.isArray(payload) ? payload : [payload];
  if (!metrics.length || metrics.length > 4 || !metrics.every(isWebVitalPayload)) {
    return Response.json({ error: "Invalid metric." }, { status: 400 });
  }

  for (const metric of metrics) logMetric(metric);
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}

function logMetric(payload: WebVitalPayload) {
  console.info(
    JSON.stringify({
      event: "web-vital",
      device: payload.device,
      responseMs: payload.responseMs,
      renderMs: payload.renderMs,
      sessionMs: payload.sessionMs,
      previewMs: payload.previewMs,
      gameStep: payload.gameStep,
      debounceMs: payload.debounceMs,
      name: payload.name,
      value: payload.value,
      rating: payload.rating,
      navigationType: payload.navigationType,
      path: performancePath(payload.path),
      route: performanceRoute(payload.path),
      routeView: payload.routeView,
      routeSubView: payload.routeSubView,
      routePhase: payload.routePhase,
      recordedAt: new Date().toISOString(),
    }),
  );
}

function isWebVitalPayload(value: unknown): value is WebVitalPayload {
  if (!value || typeof value !== "object") return false;
  const metric = value as Record<string, unknown>;
  return (
    (metric.device === undefined || metric.device === "mobile" || metric.device === "desktop") &&
    [metric.responseMs, metric.renderMs, metric.sessionMs, metric.debounceMs, metric.previewMs].every(value =>
      value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 60_000)) &&
    typeof metric.name === "string" &&
    METRIC_NAMES.has(metric.name) &&
    typeof metric.value === "number" &&
    Number.isFinite(metric.value) &&
    metric.value >= 0 &&
    (metric.previewMs === undefined || (typeof metric.previewMs === "number" && metric.previewMs <= metric.value)) &&
    (metric.gameStep === undefined || (
      (metric.name === "PAGE_CONTENT" || metric.name === "NAV_CONTENT") &&
      typeof metric.path === "string" && (metric.path === "/" || metric.path.startsWith("/games"))
    )) &&
    (metric.rating === undefined ||
      (typeof metric.rating === "string" && RATINGS.has(metric.rating))) &&
    (metric.navigationType === undefined ||
      (typeof metric.navigationType === "string" &&
        ["navigate", "reload", "back-forward", "back-forward-cache", "prerender", "restore", "soft", "history", "filter", "search"].includes(metric.navigationType))) &&
    typeof metric.path === "string" &&
    Boolean(performancePath(metric.path)) &&
    validRouteContext(metric)
  );
}
