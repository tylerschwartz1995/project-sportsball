"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { reportVital } from "./report-vital";
import { gameStep, performancePath, repeatGameStep, type GameStep } from "@/lib/performance-route-context";
import { preload } from "react-dom";

type Navigation = {
  href: string;
  replaced: Set<string>;
  gameStep?: GameStep;
  previewMs?: number;
  started: number;
  submitted: number;
  type: "soft" | "history" | "filter" | "search";
};

type Assets = Record<string, string[]>;
let navigationAssets: Assets = {};
let pending: Navigation | undefined;

export function preloadDestination(pathname: string) {
  const path = performancePath(pathname);
  if (!path || path === performancePath(location.pathname)) return;
  const script = document.querySelector<HTMLScriptElement>('script[src*="/_next/static/chunks/"]');
  const deployment = script && new URL(script.src).searchParams.get("dpl");
  const suffix = deployment ? "?dpl=" + encodeURIComponent(deployment) : "";
  for (const file of navigationAssets[path] ?? []) {
    // The manifest contains only this build's content-hashed, static filenames.
    preload("/_next/" + file + suffix, {
      as: file.endsWith(".css") ? "style" : "script",
      nonce: script?.nonce,
    });
  }
}

let lastReady: string | undefined;
let setProgress: ((busy: boolean) => void) | undefined;
let delay: ReturnType<typeof setTimeout>;
let expiry: ReturnType<typeof setTimeout>;

function finishNavigation() {
  clearTimeout(delay);
  clearTimeout(expiry);
  pending = undefined;
  setProgress?.(false);
}

function key(url: URL) {
  const params = url.searchParams.toString();
  return url.pathname + (params ? `?${params}` : "");
}

export function startNavigation(url: URL, type: Navigation["type"], started = performance.now()) {
  if (url.origin !== location.origin) return;
  const href = key(url);
  const replaced = pending?.replaced ?? new Set<string>();
  if (pending) replaced.add(pending.href);
  finishNavigation();
  const from = new URL(location.href);
  if ((href === lastReady && key(from) === href) || !performancePath(url.pathname)) return;
  pending = {
    href, started, type, replaced, submitted: performance.now(),
    gameStep: type === "soft" || type === "filter" ? gameStep(from, url) : undefined,
  };
  preloadDestination(url.pathname);
  delay = setTimeout(() => setProgress?.(true), 120);
  // A prevented click or a redirect may have no matching completion marker.
  expiry = setTimeout(finishNavigation, 15_000);
}

export function markLocalNavigation(target: URL) {
  if (pending?.href === key(target)) pending.gameStep = repeatGameStep(pending.gameStep);
}

// Include an early scoreboard or recent page in the final measurement.
// It must never finish the navigation or trigger its own beacon.
export function useGamePreview(preview: { pathname: string; search: string; recent?: boolean } | null) {
  useEffect(() => {
    const navigation = pending;
    if (!preview || !navigation?.gameStep) return;
    const href = preview.pathname + (preview.search ? "?" + preview.search : "");
    if (navigation.href !== href) return;
    if (preview.recent && navigation.gameStep === "open") navigation.gameStep = "reopen";
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (pending === navigation) navigation.previewMs ??= performance.now() - navigation.started;
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [preview]);
}

export function NavigationMetrics({ assets }: { assets: Assets }) {
  const [busy, setBusy] = useState(false);
  // A router refresh can replace the asset map while an in-flight visit
  // is finishing. Keep its click listener and completion timer alive.
  useEffect(() => { navigationAssets = assets; }, [assets]);
  useEffect(() => {
    setProgress = setBusy;
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      // A division jump during a Teams navigation is part of the same visit.
      if (url.hash && key(url) === pending?.href) return;
      if (key(url) !== key(new URL(location.href))) startNavigation(url, "soft");
      else if (pending && !url.hash && url.origin === location.origin) finishNavigation();
    };
    const pop = () => startNavigation(new URL(location.href), "history");
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop);
    return () => {
      setProgress = undefined;
      finishNavigation();
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  return (
    <div aria-live="polite" aria-atomic="true" className="navigation-progress">
      {busy && <span className="sr-only">Loading…</span>}
    </div>
  );
}

// Only use a matching response that completed during this navigation. A client
// sort, router-cache hit or still-streaming page may have no such resource.
function responseTiming(navigation: Navigation | undefined, end: number) {
  const resource = navigation
    ? (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .reverse().find(entry => {
        if (entry.startTime < navigation.submitted || entry.responseEnd > end || !entry.name.includes("_rsc=")) return false;
        const url = new URL(entry.name);
        url.searchParams.delete("_rsc");
        return url.origin === location.origin && key(url) === navigation.href;
      })
    : performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!resource?.responseEnd || resource.responseEnd > end) return {};
  return {
    responseMs: resource.responseEnd - (navigation?.submitted ?? 0),
    renderMs: end - resource.responseEnd,
    sessionMs: resource.serverTiming?.find(t => t.name === "session")?.duration,
  };
}

/** Mount inside resolved route content, never its loading shell. */
export function NavigationComplete() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const href = path + (search ? `?${search}` : "");
  useEffect(() => {
    const navigation = pending;
    if (navigation && navigation.href !== href) {
      // A superseded tab can commit while the final click is still pending.
      if (navigation.replaced.has(href)) return;
      // A new page may redirect. Never attribute that timing to the original link.
      if (key(new URL(location.href)) === href && href !== lastReady) {
        lastReady = href;
        finishNavigation();
      }
      return;
    }
    if (!navigation && lastReady) {
      lastReady = href;
      return;
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (pending !== navigation || (!navigation && lastReady) || key(new URL(location.href)) !== href) return;
        lastReady = href;
        finishNavigation();
        const end = performance.now();
        const start = navigation?.started ?? 0;
        const duration = end - start;
        const label = navigation ? "sportsball-navigation-content" : "sportsball-document-content";
        const detail = {
          name: navigation?.type === "search" ? "SEARCH_CONTENT" : navigation ? "NAV_CONTENT" : "PAGE_CONTENT",
          value: duration, navigationType: navigation?.type ?? "navigate",
          gameStep: navigation ? navigation.gameStep : path === "/games" || path === "/" ? "launch" : undefined,
          previewMs: navigation?.previewMs,
          ...responseTiming(navigation, end),
          debounceMs: navigation?.type === "search" ? navigation.submitted - start : undefined,
        };
        performance.measure(label, { start, end, detail });
        if (duration > 60_000 || document.visibilityState !== "visible") return;
        reportVital(detail, path, search);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [href, path, search]);
  return <span hidden data-scroll-content-ready={href} />;
}
