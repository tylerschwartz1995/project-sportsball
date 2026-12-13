"use client";

import { useSearchParams } from "next/navigation";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";

export function useDetailedMetrics() {
  return useSearchParams().get("metrics") === "detailed";
}

export function MetricView() {
  const detailed = useDetailedMetrics();
  function select(next: boolean) {
    if (next === detailed) return;
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("metrics", "detailed");
    else {
      url.searchParams.delete("metrics");
      if (detailSorts.has(url.searchParams.get("tableSort") ?? "")) {
        for (const key of ["tableSort", "tableDirection", "tablePage"]) url.searchParams.delete(key);
      }
    }
    prepareScrollNavigation(url.href, "preserve");
    window.history.replaceState(null, "", url);
  }
  return (
    <div className="metric-view" role="group" aria-label="Table columns">
      <button type="button" aria-pressed={!detailed} onClick={() => select(false)}>Standard</button>
      <button type="button" aria-pressed={detailed} onClick={() => select(true)}>Detailed</button>
    </div>
  );
}

export const detailSorts = new Set([
  "onIceXGoalsForPer60", "onIceXGoalsAgainstPer60",
  "highDangerGoalsSaved", "mediumDangerGoalsSaved", "lowDangerGoalsSaved",
]);
