"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useContext } from "react";
import { startNavigation } from "@/components/shell/navigation-metrics";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";
import { PendingTab } from "@/components/shell/tab-intent";
import { resolveUrlChoice } from "@/lib/shareable-state";

export function useUrlChoice<T extends string>(
  parameter: string,
  choices: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const pathname = usePathname();
  const pending = useContext(PendingTab);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = (pending ? new URLSearchParams(pending.search) : searchParams).get(parameter);
  const value = resolveUrlChoice(requested, choices, fallback);

  const setValue = useCallback(
    (next: T) => {
      const opening = pending && pending.pathname !== window.location.pathname;
      const params = new URLSearchParams(opening ? pending.search : window.location.search);
      if (next === fallback) params.delete(parameter);
      else params.set(parameter, next);
      const url = new URL(pending?.pathname ?? pathname, window.location.origin);
      url.search = params.toString();
      url.hash = window.location.hash;
      startNavigation(url, "filter");
      prepareScrollNavigation(url.href, "preserve");
      // A control on a recent page may be pressed before that page's
      // navigation commits. Never write the choice to the outgoing page.
      if (opening) router.push(url.pathname + url.search, { scroll: false });
      else window.history.replaceState(null, "", url);
    },
    [fallback, parameter, pathname, pending, router],
  );

  return [value, setValue];
}
