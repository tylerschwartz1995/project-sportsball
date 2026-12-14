"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { reportVital } from "./report-vital";

type Navigation = {
  href: string;
  started: number;
  submitted: number;
  type: "soft" | "history" | "filter" | "search";
};

let pending: Navigation | undefined;
let documentReady = false;
function key(url: URL) {
  const params = url.searchParams.toString();
  return url.pathname + (params ? `?${params}` : "");
}

export function startNavigation(url: URL, type: Navigation["type"], started = performance.now()) {
  if (url.origin !== location.origin) return;
  pending = { href: key(url), started, type, submitted: performance.now() };
}

export function NavigationMetrics() {
  useEffect(() => {
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (key(url) !== key(new URL(location.href))) startNavigation(url, "soft");
    };
    const pop = () => startNavigation(new URL(location.href), "history");
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  return null;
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
    if (navigation ? navigation.href !== href : documentReady) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (pending !== navigation || (!navigation && documentReady) || key(new URL(location.href)) !== href) return;
        documentReady = true;
        pending = undefined;
        const end = performance.now();
        const start = navigation?.started ?? 0;
        const duration = end - start;
        const label = navigation ? "sportsball-navigation-content" : "sportsball-document-content";
        performance.measure(label, { start, end });
        if (duration > 60_000 || document.visibilityState !== "visible") return;
        reportVital({
          name: navigation?.type === "search" ? "SEARCH_CONTENT" : navigation ? "NAV_CONTENT" : "PAGE_CONTENT",
          value: duration, navigationType: navigation?.type ?? "navigate",
          ...responseTiming(navigation, end),
          debounceMs: navigation?.type === "search" ? navigation.submitted - start : undefined,
        }, path, search);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [href, path, search]);
  return <span hidden data-scroll-content-ready={href} />;
}
