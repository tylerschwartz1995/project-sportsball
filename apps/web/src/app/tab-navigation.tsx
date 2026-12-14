"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useRef, type ReactNode } from "react";
import { ScrollNavigation } from "@/components/shell/scroll-navigation";
import { SearchPanel } from "./search/search-panel";
import { matchesDirectory, PendingTab, TabIntent, type TabLocation, type TeamDirectory } from "@/components/shell/tab-intent";

type Preview = TabLocation & { directory?: ReactNode };

// Keep the normal Next navigation, including the session check and fresh data.
// React discards the immediate view when that navigation commits or is superseded.
export function TabNavigation({ children }: { children: ReactNode }) {
  const path = usePathname();
  const recent = useRef<(TeamDirectory & { until: number }) | undefined>(undefined);
  const [pending, preview] = useOptimistic<Preview | null>(null);
  const intent = useMemo(() => ({
    remember(directory: TeamDirectory | undefined) {
      recent.current = directory && { ...directory, until: performance.now() + 30_000 };
    },
    open(href: string) {
      const { pathname, searchParams } = new URL(href, location.origin);
      const search = searchParams.toString();
      if (pathname === "/search" && !searchParams.has("q")) {
        preview({ pathname, search });
      } else if (pathname === "/teams" && recent.current &&
          performance.now() < recent.current.until && matchesDirectory(recent.current, searchParams)) {
        preview({ pathname, search, directory: recent.current.page });
      }
    },
  }), [preview]);

  useEffect(() => {
    const clear = () => { recent.current = undefined; };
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
          : pending?.directory ?? children}
      </PendingTab>
    </TabIntent>
  );
}
