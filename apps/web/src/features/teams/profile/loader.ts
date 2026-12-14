import { getMoneyPuckTeamSeason, getTeamSchedule, listMoneyPuckSeasonUnits } from "@/data/performance-cache";
import { withReadContext } from "@/data/read-context";
import { parseNhlId } from "@/contracts/entity";
import { parseSeasonId } from "@/contracts/season";
import { gameTypeForPhase, parseSeasonPhase } from "@/contracts/season-phase";
import {
  getCachedStandings,
  getCachedTeamIdentityForSeason,
  getCachedTeamSeasonDetail,
  getCachedTeamSeasonProfile,
  listCachedScheduleSeasons,
  listCachedTeamScheduleSeasonIds,
  listCachedTeamSeasonIds,
} from "@/data/page-cache";
import { notFound } from "next/navigation";
import "server-only";
import {
  TeamPageProps,
  firstValue,
  parseTeamView,
  teamViewTabs,
} from "./logic";
async function loadTeamPageData({ params, searchParams }: TeamPageProps) {
  const nhlTeamId = parseNhlId((await params).id);
  if (nhlTeamId === null) {
    notFound();
  }
  const pageParams = await searchParams;
  const requestedView = parseTeamView(firstValue(pageParams.view));
  const needsSchedule =
    requestedView === "schedule" || requestedView === "overview";
  const [seasons, teamSeasonIds, scheduleSeasonIds] = await Promise.all([
    listCachedScheduleSeasons(),
    listCachedTeamSeasonIds(nhlTeamId),
    listCachedTeamScheduleSeasonIds(nhlTeamId),
  ]);
  const teamSeasonIdSet = new Set([
    ...teamSeasonIds,
    ...scheduleSeasonIds,
  ]);
  const availableSeasons = seasons.filter((season) =>
    teamSeasonIdSet.has(season.id),
  );
  const requestedSeason = firstValue(pageParams.season);
  const phase = parseSeasonPhase(firstValue(pageParams.phase));
  const gameType = gameTypeForPhase(phase);
  const parsedSeason = parseSeasonId(requestedSeason);
  const selectedSeason =
    availableSeasons.find((season) => season.id === parsedSeason) ??
    availableSeasons[0];
  if (!selectedSeason) {
    notFound();
  }
  const view = requestedView;
  const [
    detail,
    advanced,
    scheduleGames,
    scheduleTeam,
    forwardLines,
    defensivePairings,
    standings,
  ] = await Promise.all([
    view === "overview" || view === "skaters" || view === "goalies"
      ? getCachedTeamSeasonDetail(nhlTeamId, selectedSeason.id, gameType, view)
      : getCachedTeamSeasonProfile(nhlTeamId, selectedSeason.id),
    view === "advanced"
      ? getMoneyPuckTeamSeason(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve(null),
    needsSchedule
      ? getTeamSchedule(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve([]),
    !teamSeasonIds.includes(selectedSeason.id)
      ? getCachedTeamIdentityForSeason(nhlTeamId, selectedSeason.id)
      : Promise.resolve(null),
    view === "lines" && gameType === 2
      ? listMoneyPuckSeasonUnits(selectedSeason.id, "line", {
          teamNhlId: nhlTeamId,
          minimumIceTimeSeconds: 0,
          limit: 500,
        })
      : Promise.resolve([]),
    view === "lines" && gameType === 2
      ? listMoneyPuckSeasonUnits(selectedSeason.id, "pairing", {
          teamNhlId: nhlTeamId,
          minimumIceTimeSeconds: 0,
          limit: 500,
        })
      : Promise.resolve([]),
    view === "overview" && phase === "regular"
      ? getCachedStandings(selectedSeason.id)
      : [],
  ]);
  const profileDetail =
    detail ??
    (scheduleTeam
      ? {
          team: scheduleTeam,
          seasonId: selectedSeason.id,
          regularSeason: null,
          playoffs: null,
          skaters: [],
          goalies: [],
        }
      : null);
  if (!profileDetail) {
    notFound();
  }
  const viewTabs = teamViewTabs({
    nhlTeamId: profileDetail.team.nhlTeamId,
    seasonId: selectedSeason.id,
    phase,
  });
  const overviewStats =
    phase === "playoffs" ? profileDetail.playoffs : profileDetail.regularSeason;
  return {
    selectedSeason,
    phase,
    profileDetail,
    availableSeasons,
    view,
    viewTabs,
    overviewStats,
    standing: standings.find((row) => row.nhlTeamId === nhlTeamId),
    gameType,
    scheduleGames,
    forwardLines,
    defensivePairings,
    advanced,
  } as const;
}

export function loadTeamPage(...args: Parameters<typeof loadTeamPageData>) {
  return withReadContext("teams/profile", () => loadTeamPageData(...args));
}
