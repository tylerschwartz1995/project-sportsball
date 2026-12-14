import { withReadContext } from "@/data/read-context";
import { parseSeasonId } from "@/contracts/season";
import {
  getCachedStandings,
  listCachedSeasons,
  listCachedTeamsBySeason,
  listCachedTeamRecords,
} from "@/data/page-cache";
import { firstQueryValue } from "@/lib/directory";
import { TeamsPageProps } from "./logic";

import "server-only";
import { parseSeasonPhase, gameTypeForPhase } from "@/contracts/season-phase";
async function loadTeamsPageData({ searchParams }: TeamsPageProps) {
  const params = await searchParams;
  const seasons = await listCachedSeasons();
  const parsedSeason = parseSeasonId(firstQueryValue(params.season));
  const selectedSeason =
    seasons.find((season) => season.id === parsedSeason) ?? seasons[0];
  const phase = parseSeasonPhase(firstQueryValue(params.phase));
  const browse = firstQueryValue(params.view) !== "basic";
  const [teams, standings] = await Promise.all([
    selectedSeason
      ? (browse ? listCachedTeamRecords : listCachedTeamsBySeason)(selectedSeason.id, gameTypeForPhase(phase))
      : [],
    selectedSeason && browse ? getCachedStandings(selectedSeason.id) : [],
  ]);
  const ranks = new Map(standings.map((row) => [row.nhlTeamId, row]));
  const sortedTeams = [...teams].sort((left, right) =>
    left.team.name.localeCompare(right.team.name),
  );

  return {
    selectedSeason,
    seasons,
    sortedTeams,
    browse,
    ranks,
    phase,
  } as const;
}

export function loadTeamsPage(...args: Parameters<typeof loadTeamsPageData>) {
  return withReadContext("teams/directory", () => loadTeamsPageData(...args));
}
