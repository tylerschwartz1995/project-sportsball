import { withReadContext } from "@/data/read-context";
import { parseSeasonId } from "@/contracts/season";
import { getCachedStandingsSnapshot, listCachedSeasons } from "@/data/page-cache";
import { firstQueryValue } from "@/lib/directory";
import "server-only";
import type { StandingsPageProps } from "./logic";

async function loadStandingsPageData({ searchParams }: StandingsPageProps) {
  const params = await searchParams;
  const seasons = await listCachedSeasons();
  const parsedSeason = parseSeasonId(firstQueryValue(params.season));
  const selectedSeason =
    seasons.find((season) => season.id === parsedSeason) ?? seasons[0];
  const snapshot = selectedSeason
    ? await getCachedStandingsSnapshot(selectedSeason.id)
    : { standings: [], matchesDirectory: false };
  return { selectedSeason, seasons, ...snapshot };
}

export function loadStandingsPage(
  ...args: Parameters<typeof loadStandingsPageData>
) {
  return withReadContext("standings/directory", () =>
    loadStandingsPageData(...args),
  );
}
