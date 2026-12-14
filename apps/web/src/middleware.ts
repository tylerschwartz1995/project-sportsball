import { NextRequest, NextResponse } from "next/server";
import { performanceRoute, sessionActivity } from "./lib/performance-route-context";
import { authConfiguration, privateAccessRequired } from "./auth/access";
import { passkeysEnabled, publicPasskeyPaths } from "./auth/passkeys";
import { checkSession, privateResponse } from "./auth/server";
import { measureSession } from "./auth/session-database";

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // Charts and theme controls use inline styles.
    "img-src 'self' data: https://assets.nhle.com",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  // Replace any supplied nonce/CSP: only the server chooses script authorization.
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const next = () => NextResponse.next({ request: { headers } });
  const response = await authorize(request, next);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

let lastCheck: number | undefined;

async function authorize(request: NextRequest, next: () => NextResponse) {
  if (!privateAccessRequired()) return next();
  const path = request.nextUrl.pathname;
  if (path === "/api/ingestion/revalidate" && request.method === "POST") return privateResponse(next());
  // Only public login/install assets: never exempt _next/data, image optimization or arbitrary APIs.
  if (path.startsWith("/_next/static/") || ["/favicon.ico", "/apple-icon.png", "/manifest.webmanifest", "/app-icon-192.png", "/app-icon-512.png"].includes(path)) return next();
  try { authConfiguration(); } catch {
    return privateResponse(new NextResponse("Sign-in is not configured.", { status: 503 }));
  }
  if ((path.startsWith("/api/passkey/") && passkeysEnabled() && publicPasskeyPaths.has(path.slice("/api/passkey".length))) || ["/api/auth/send-code", "/api/auth/verify-code", "/api/auth/sign-out"].includes(path)) {
    return privateResponse(next());
  }
  const response = next();
  const now = Date.now();
  const activity = sessionActivity(lastCheck, now);
  lastCheck = now;
  const started = performance.now();
  const { result, timing } = await measureSession(() => checkSession(request, response));
  const route = performanceRoute(path);
  if (route && result === "allowed") {
    const durationMs = Math.round((performance.now() - started) * 10) / 10;
    response.headers.append("Server-Timing", `session;dur=${durationMs}`);
    console.info(JSON.stringify({
      event: "session-check", route, durationMs, activity, ...timing,
      ...(process.env.VERCEL_REGION && { sessionRegion: process.env.VERCEL_REGION === "pdx1" ? "pdx1" : "other" }),
      recordedAt: new Date().toISOString(),
    }));
  }
  if (result === "allowed") {
    if (path === "/login") {
      const redirect = NextResponse.redirect(new URL("/", request.url));
      for (const cookie of response.headers.getSetCookie()) redirect.headers.append("Set-Cookie", cookie);
      return privateResponse(redirect);
    }
    return privateResponse(response);
  }
  if (path === "/login" && result === "denied") return privateResponse(response);
  if (result === "unavailable") return privateResponse(new NextResponse("Sign-in is temporarily unavailable.", { status: 503 }));
  const denied = path.startsWith("/api/") || request.method !== "GET"
    ? new NextResponse("Sign in to Sportsball.", { status: 401 })
    : NextResponse.redirect(new URL("/login", request.url));
  return privateResponse(denied);
}

// Only skip the public build assets already exempt above. Keep the nonce and
// access checks on documents, RSC, data requests, images and every API.
// The hosting adapter still resolves the Node function as src/middleware.ts.
// Switch back to proxy.ts once it also supports per-function regions there.
export const config = { runtime: "nodejs", matcher: "/((?!_next/static/).*)" };
