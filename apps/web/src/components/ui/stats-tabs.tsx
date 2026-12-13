"use client";

import { useSearchParams } from "next/navigation";
import { ViewTabs } from "@/components/ui/view-tabs";
import type { SeasonPhase } from "@/contracts/season-phase";

export function StatsTabs({
  subject,
  browse = false,
  leaders = false,
  advanced = false,
  seasonId,
  phase = "regular",
  type = "skaters",
}: {
  subject: "teams" | "players";
  browse?: boolean;
  leaders?: boolean;
  advanced?: boolean;
  seasonId: number;
  phase?: SeasonPhase;
  type?: "skaters" | "goalies";
}) {
  const current = useSearchParams();
  const params = new URLSearchParams({ season: String(seasonId), phase });
  const leadersHref = `/players?${params}&view=leaders`;
  if (subject === "players") {
    params.set("type", type);
    for (const key of ["q", "position", "sort", "dir", "minimum", "situation", "tableSort", "tableDirection"]) {
      const value = current.get(key);
      if (value && (key !== "position" || type === "skaters")) params.set(key, value);
    }
    // GP and player name have the same meaning on both tabs. Points and P/60 do not.
    const name = type === "goalies" ? "goalie" : "player";
    const sort = current.get(advanced ? "tableSort" : "sort");
    if (sort === "games" || sort === (advanced ? name : "name")) {
      params.set(advanced ? "sort" : "tableSort", sort === "games" ? "games" : advanced ? "name" : name);
      params.set(advanced ? "dir" : "tableDirection", current.get(advanced ? "tableDirection" : "dir") ?? (sort === "games" ? "desc" : "asc"));
    }
  }
  const advancedParams = new URLSearchParams(params);
  advancedParams.set("type", subject === "teams" ? "teams" : type);
  return (
    <ViewTabs
      active={leaders ? "leaders" : browse ? "browse" : advanced ? "advanced" : "basic"}
      ariaLabel={`${subject === "teams" ? "Team" : "Player"} statistics`}
      tabs={[
        ...(subject === "teams"
          ? [{ id: "browse", label: "Browse", href: `/teams?${params}` }]
          : [{ id: "leaders", label: "Leaders", href: leadersHref }]),
        {
          id: "basic",
          label: "Basic Stats",
          prefetch: advanced,
          href: `/${subject}?${params}&view=basic`,
        },
        ...(subject === "players" && phase === "playoffs" ? [] : [{
          id: "advanced",
          label: "Advanced Stats",
          prefetch: !advanced,
          href: `/analytics?${advancedParams}`,
        }]),
      ]}
    />
  );
}
