import "server-only";
import { withReadContext } from "@/data/read-context";
import { parseSeasonPhase, gameTypeForPhase } from "@/contracts/season-phase";
import { parseSeasonId } from "@/contracts/season";
import {
  listCachedSeasons,
  listCachedTeamsBySeason,
  listCachedTeamRecords,
} from "@/data/page-cache";
import { firstQueryValue } from "@/lib/directory";
import type { TeamsPageProps } from "./logic";

async function loadTeamsPageData({ searchParams }: TeamsPageProps) {
  const params = await searchParams;
  const seasons = await listCachedSeasons();
  const parsedSeason = parseSeasonId(firstQueryValue(params.season));
  const selectedSeason =
    seasons.find((season) => season.id === parsedSeason) ?? seasons[0];
  const phase = parseSeasonPhase(firstQueryValue(params.phase));
  const browse = firstQueryValue(params.view) !== "basic";
  const seasonId = selectedSeason?.id;
  const selection = { seasonId, seasons, phase };
  if (seasonId && browse) {
    const records = await listCachedTeamRecords(seasonId, gameTypeForPhase(phase));
    const directory = {
      seasonId, seasons, phase,
      teams: records.map(({ team, stats, division, conference }) => ({
        nhlTeamId: team.nhlTeamId,
        name: team.name,
        abbreviation: team.abbreviation,
        division,
        conference,
        record: phase === "regular"
          ? `${stats.wins}–${stats.regulationLosses}–${stats.overtimeLosses + stats.shootoutLosses}`
          : `${stats.wins}–${stats.losses}`,
      })).sort((a, b) => a.name.localeCompare(b.name)),
    };
    return { ...selection, directory, sortedTeams: [] };
  }
  const teams = seasonId ? await listCachedTeamsBySeason(seasonId, gameTypeForPhase(phase)) : [];
  const sortedTeams = [...teams].sort((a, b) => a.team.name.localeCompare(b.team.name));
  return { ...selection, sortedTeams, directory: undefined };
}

export function loadTeamsPage(...args: Parameters<typeof loadTeamsPageData>) {
  return withReadContext("teams/directory", () => loadTeamsPageData(...args));
}
