import { withReadContext } from "@/data/read-context";
import { parseSeasonId } from "@/contracts/season";
import { getCachedStandings, listCachedSeasons } from "@/data/page-cache";
import { firstQueryValue } from "@/lib/directory";
import "server-only";
import type { StandingsPageProps } from "./logic";

async function loadStandingsPageData({ searchParams }: StandingsPageProps) {
  const params = await searchParams;
  const seasons = await listCachedSeasons();
  const parsedSeason = parseSeasonId(firstQueryValue(params.season));
  const selectedSeason =
    seasons.find((season) => season.id === parsedSeason) ?? seasons[0];
  const standings = selectedSeason
    ? await getCachedStandings(selectedSeason.id)
    : [];
  return { selectedSeason, seasons, standings };
}

export function loadStandingsPage(
  ...args: Parameters<typeof loadStandingsPageData>
) {
  return withReadContext("standings/directory", () =>
    loadStandingsPageData(...args),
  );
}
