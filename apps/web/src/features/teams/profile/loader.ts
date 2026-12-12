import { listMoneyPuckSeasonUnits } from "@/data/performance-cache";
import { getMoneyPuckPlayerSeasons } from "@/data/performance-cache";
import { withReadContext } from "@/data/read-context";
import { parseNhlId } from "@/contracts/entity";
import { parseSeasonId } from "@/contracts/season";
import { gameTypeForPhase, parseSeasonPhase } from "@/contracts/season-phase";
import { getMoneyPuckTeamSeason } from "@/data/performance-cache";
import { getTeamSchedule } from "@/data/performance-cache";
import {
  getCachedStandings,
  getCachedTeamIdentityForSeason,
  getCachedTeamSeasonDetail,
  getCachedTeamSeasonProfile,
  listCachedScheduleSeasons,
  listCachedSeasons,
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
    needsSchedule ? listCachedScheduleSeasons() : listCachedSeasons(),
    listCachedTeamSeasonIds(nhlTeamId),
    needsSchedule
      ? listCachedTeamScheduleSeasonIds(nhlTeamId)
      : Promise.resolve([]),
  ]);
  const teamSeasonIdSet = new Set([
    ...teamSeasonIds,
    ...(needsSchedule ? scheduleSeasonIds : []),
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
      ? getCachedTeamSeasonDetail(nhlTeamId, selectedSeason.id, gameType)
      : getCachedTeamSeasonProfile(nhlTeamId, selectedSeason.id),
    view === "advanced"
      ? getMoneyPuckTeamSeason(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve(null),
    needsSchedule
      ? getTeamSchedule(nhlTeamId, selectedSeason.id, gameType)
      : Promise.resolve([]),
    needsSchedule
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
  const rosterAdvanced =
    gameType === 2 && (view === "skaters" || view === "goalies")
      ? await getMoneyPuckPlayerSeasons(
          (view === "skaters"
            ? profileDetail.skaters
            : profileDetail.goalies
          ).map((player) => player.nhlPlayerId),
          selectedSeason.id,
        )
      : [];
  const skaterAdvanced = Object.fromEntries(
    rosterAdvanced.map((player) => [
      player.nhlPlayerId,
      player.skaterSituations.find(
        (row) => row.team.nhlTeamId === nhlTeamId && row.situation === "5on5",
      ) ?? null,
    ]),
  );
  const goalieAdvanced = Object.fromEntries(
    rosterAdvanced.map((player) => {
      const row = player.goalieSituations.find(
        (row) => row.team.nhlTeamId === nhlTeamId && row.situation === "all",
      );
      const goalsSaved =
        row && row.expectedGoalsAgainst !== null && row.goalsAgainst !== null
          ? row.expectedGoalsAgainst - row.goalsAgainst
          : null;
      return [
        player.nhlPlayerId,
        {
          goalsSaved,
          goalsSavedPer60:
            goalsSaved !== null && row && row.iceTimeSeconds > 0
              ? (goalsSaved * 3600) / row.iceTimeSeconds
              : null,
        },
      ];
    }),
  );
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
    skaterAdvanced,
    goalieAdvanced,
    advanced,
  } as const;
}

export function loadTeamPage(...args: Parameters<typeof loadTeamPageData>) {
  return withReadContext("teams/profile", () => loadTeamPageData(...args));
}
