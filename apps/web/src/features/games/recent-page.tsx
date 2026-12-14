"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { PendingTab, TabIntent } from "@/components/shell/tab-intent";

const Save = createContext<(() => void) | null>(null);

/** Keep the resolved schedule or opening view for a repeat visit. The
 * transient preview never replaces the real navigation or renews itself. */
export function RecentGamesPage({ children }: { children: ReactNode }) {
  const intent = useContext(TabIntent);
  const pathname = usePathname();
  const search = useSearchParams();
  const snapshot = useRef<{ page: ReactNode; until: number } | null>(null);
  useLayoutEffect(() => {
    function expire() { if (snapshot.current) snapshot.current.until = 0; }
    document.addEventListener("visibilitychange", expire);
    return () => document.removeEventListener("visibilitychange", expire);
  }, []);
  const save = useCallback(() => {
    if (pathname === "/games" || (/^\/games\/\d+$/.test(pathname) && !search.has("view"))) {
      if (!snapshot.current || snapshot.current.page !== children) {
        snapshot.current = { page: children, until: performance.now() + 30_000 };
      }
      if (snapshot.current.until) {
        intent?.rememberGame(pathname, search.toString(), children, snapshot.current.until);
      }
    }
  }, [children, intent, pathname, search]);
  return <Save value={save}>{children}</Save>;
}

export function GamesReady() {
  const save = useContext(Save);
  const pending = useContext(PendingTab);
  useLayoutEffect(() => { if (!pending) save?.(); }, [pending, save]);
  return pending ? null : <NavigationComplete />;
}
