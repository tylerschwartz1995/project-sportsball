import { ViewTabs } from "@/components/ui/view-tabs";
import type { SeasonPhase } from "@/contracts/season-phase";

export function StatsTabs({
  subject,
  browse = false,
  advanced = false,
  seasonId,
  phase = "regular",
  type = "skaters",
}: {
  subject: "teams" | "players";
  browse?: boolean;
  advanced?: boolean;
  seasonId: number;
  phase?: SeasonPhase;
  type?: "skaters" | "goalies";
}) {
  const params = new URLSearchParams({ season: String(seasonId), phase });
  if (subject === "players") params.set("type", type);
  const advancedParams = new URLSearchParams(params);
  advancedParams.set("type", subject === "teams" ? "teams" : type);
  return (
    <ViewTabs
      active={browse ? "browse" : advanced ? "advanced" : "basic"}
      ariaLabel={`${subject === "teams" ? "Team" : "Player"} statistics`}
      tabs={[
        ...(subject === "teams"
          ? [{ id: "browse", label: "Browse", href: `/teams?${params}` }]
          : []),
        {
          id: "basic",
          label: "Basic Stats",
          prefetch: advanced,
          href: `/${subject}?${params}${subject === "teams" ? "&view=basic" : ""}`,
        },
        {
          id: "advanced",
          label: "Advanced Stats",
          prefetch: !advanced,
          href: `/analytics?${advancedParams}`,
        },
      ]}
    />
  );
}
