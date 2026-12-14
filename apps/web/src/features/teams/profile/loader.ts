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
  listCachedTeamSeasons,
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
  const seasons = (await listCachedTeamSeasons(nhlTeamId)).filter(row => row.hasSchedule);
  const availableSeasons = seasons.map(row => row.season);
  const requestedSeason = firstValue(pageParams.season);
  const phase = parseSeasonPhase(firstValue(pageParams.phase));
  const gameType = gameTypeForPhase(phase);
  const parsedSeason = parseSeasonId(requestedSeason);
  const selection = seasons.find(row => row.season.id === parsedSeason) ?? seasons[0];
  if (!selection) notFound();
  const { season: selectedSeason, hasStats } = selection;
  const view = requestedView;
  const roster = view === "overview" || view === "skaters" || view === "goalies";
  const [
    detail,
    advanced,
    scheduleGames,
    scheduleTeam,
    forwardLines,
    defensivePairings,
    standings,
  ] = await Promise.all([
    !hasStats ? null : roster
      ? getCachedTeamSeasonDetail(nhlTeamId, selectedSeason.id, gameType, view)
      : getCachedTeamSeasonProfile(nhlTeamId, selectedSeason.id),
    view === "advanced"
      ? getMoneyPuckTeamSeason(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve(null),
    needsSchedule
      ? getTeamSchedule(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve([]),
    !hasStats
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
