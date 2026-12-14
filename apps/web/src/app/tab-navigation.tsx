"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  startTransition, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, type ReactNode,
} from "react";
import { ScrollNavigation } from "@/components/shell/scroll-navigation";
import { useGamePreview } from "@/components/shell/navigation-metrics";
import { SearchPanel } from "./search/search-panel";
import { matchesDirectory, PendingTab, TabIntent, type TabLocation, type TeamDirectory } from "@/components/shell/tab-intent";

type Preview = TabLocation & { page?: ReactNode; recent?: boolean };

// Replacing an anchor between pointerdown and pointerup cancels the native
// click. Keep that same element only while the matching directory is pressed.
function useVisibleTab(pending: Preview | null, path: string) {
  const search = useSearchParams();
  const [pressed, setPressed] = useState<Preview | null>(null);
  const matches = pressed?.pathname === path && pressed.search === search.toString();
  const visible = pending ?? (matches ? pressed : null);

  useLayoutEffect(() => {
    if (!visible?.page) return;
    const controller = new AbortController();
    const { signal } = controller;
    const options = { capture: true, signal };
    let pointer: number | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const finish = () => {
      if (pointer === undefined) return;
      pointer = undefined;
      clearTimeout(timer);
      setPressed(null);
    };
    document.addEventListener("pointerdown", event => {
      if (!event.isPrimary || !(event.target instanceof Element)) return;
      if (!event.target.closest("#main-content a, #main-content button")) return;
      pointer = event.pointerId;
      clearTimeout(timer);
      setPressed(visible);
    }, options);
    // Release after the link handler, in the same transition as its destination.
    // Otherwise the intermediate Teams page can consume the new navigation timing.
    window.addEventListener("click", () => startTransition(finish), { signal });
    window.addEventListener("auxclick", finish, { signal });
    document.addEventListener("pointerup", event => {
      if (event.pointerId !== pointer) return;
      // A drag can end without a click. Give delayed touch clicks time to arrive.
      timer = setTimeout(finish, event.pointerType === "touch" ? 500 : 0);
    }, options);
    document.addEventListener("pointercancel", event => {
      if (event.pointerId === pointer) finish();
    }, options);
    // WebKit ends a dragged link without pointerup or pointercancel.
    document.addEventListener("dragend", finish, options);
    document.addEventListener("visibilitychange", finish, options);
    window.addEventListener("blur", finish, { signal });
    return () => {
      controller.abort();
      finish();
    };
  }, [visible]);
  return visible;
}

// Keep the normal Next navigation, including the session check and fresh data.
// React discards the immediate view when that navigation commits or is superseded.
export function TabNavigation({ children }: { children: ReactNode }) {
  const path = usePathname();
  const recent = useRef<(TeamDirectory & { until: number }) | undefined>(undefined);
  const games = useRef(new Map<string, { search: string; page: ReactNode; until: number }>());
  const [requested, preview] = useOptimistic<Preview | null>(null);
  const pending = useVisibleTab(requested, path);
  useGamePreview(pending);
  const intent = useMemo(() => ({
    remember(directory: TeamDirectory | undefined) {
      recent.current = directory && { ...directory, until: performance.now() + 30_000 };
    },
    rememberGame(pathname: string, search: string, page: ReactNode, until: number) {
      // One exact return address per page, bounded even on a long visit.
      const entries = games.current;
      entries.delete(pathname);
      entries.set(pathname, { search, page, until });
      if (entries.size > 4) entries.delete(entries.keys().next().value!);
    },
    open(href: string, initialPage?: ReactNode) {
      const { pathname, searchParams } = new URL(href, location.origin);
      const search = searchParams.toString();
      const saved = games.current.get(pathname);
      if (saved && saved.search === search && performance.now() < saved.until) {
        preview({ pathname, search, page: saved.page, recent: true });
      } else if (initialPage) {
        preview({ pathname, search, page: initialPage });
      } else if (pathname === "/search" && !searchParams.has("q")) {
        preview({ pathname, search });
      } else if (pathname === "/teams" && recent.current &&
          performance.now() < recent.current.until && matchesDirectory(recent.current, searchParams)) {
        preview({ pathname, search, page: recent.current.page });
      }
    },
  }), [preview]);

  useEffect(() => {
    const clear = () => { recent.current = undefined; games.current.clear(); };
    if (path === "/login" || path.startsWith("/account/")) clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [path]);

  const showingSearch = (pending?.pathname ?? path) === "/search";
  return (
    <TabIntent value={intent}>
      <PendingTab value={pending}>
        <ScrollNavigation />
        {showingSearch
          ? <SearchPanel>{pending ? null : children}</SearchPanel>
          : pending?.page ?? children}
      </PendingTab>
    </TabIntent>
  );
}
