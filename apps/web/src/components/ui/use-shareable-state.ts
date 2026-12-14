"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { startNavigation } from "@/components/shell/navigation-metrics";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";
import { resolveUrlChoice } from "@/lib/shareable-state";

export function useUrlChoice<T extends string>(
  parameter: string,
  choices: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get(parameter);
  const value = resolveUrlChoice(requested, choices, fallback);

  const setValue = useCallback(
    (next: T) => {
      const params = new URLSearchParams(window.location.search);
      if (next === fallback) params.delete(parameter);
      else params.set(parameter, next);
      const url = new URL(pathname, window.location.origin);
      url.search = params.toString();
      url.hash = window.location.hash;
      startNavigation(url, "filter");
      prepareScrollNavigation(url.href, "preserve");
      window.history.replaceState(null, "", url);
    },
    [fallback, parameter, pathname],
  );

  return [value, setValue];
}
