import { StatsTabs } from "@/components/ui/stats-tabs";
import { WorkspacePageHeader } from "@/components/ui/workspace-primitives";
import type { SeasonSummary } from "@/contracts/season";
import type { SeasonPhase } from "@/contracts/season-phase";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { SeasonPicker } from "@/features/league/season-picker";
import Link from "@/components/ui/exploration-link";

export function DirectoryEmptyState({
  clearHref,
  query,
}: {
  clearHref: string;
  query: string;
}) {
  return (
    <div className="workspace-empty-state mt-5">
      <strong>No players match these filters.</strong>
      <span>
        Try a broader search or remove optional filters for this season.
      </span>
      <Link href={`/search?q=${encodeURIComponent(query)}`}>
        Search All Seasons for {query || "a Player"} →
      </Link>
      <Link href={clearHref}>Clear filters</Link>
    </div>
  );
}

export function DirectoryHeader({
  selectedSeason, seasons, phase, category, params,
}: {
  selectedSeason: SeasonSummary | undefined;
  seasons: SeasonSummary[];
  phase: SeasonPhase;
  category: "skaters" | "goalies";
  params: Record<string, string>;
}) {
  return (
    <>
      <WorkspacePageHeader
        eyebrow="Player statistics"
        title="Players"
        description=""
        action={
          <SeasonPicker seasons={seasons} selectedSeasonId={selectedSeason?.id} params={params} />
        }
      />
      {selectedSeason && (
        <div className="reference-stats-context">
          <StatsTabs
            leaders={params.view === "leaders"} subject="players"
            seasonId={selectedSeason.id} phase={phase} type={category}
          />
          <SeasonPhaseFilter
            active={phase}
            path="/players"
            params={{ ...params, season: selectedSeason.id }}
          />
        </div>
      )}
    </>
  );
}
