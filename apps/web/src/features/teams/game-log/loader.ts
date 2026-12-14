import { withReadContext } from "@/data/read-context";
import { parseNhlId } from "@/contracts/entity";
import { parseSeasonId } from "@/contracts/season";
import {
  gameTypeForPhase,
  parseSeasonPhase
} from "@/contracts/season-phase";

import { getCachedTeamGameLog, listCachedTeamSeasons } from "@/data/page-cache";

import { notFound } from "next/navigation";
import "server-only";
import { firstValue, type TeamGamesPageProps } from "./logic";

async function loadTeamGamesPageData({
  params,
  searchParams,
}: TeamGamesPageProps) {
  const nhlTeamId = parseNhlId((await params).id);
  if (nhlTeamId === null) {
    notFound();
  }
  const seasons = await listCachedTeamSeasons(nhlTeamId);
  const availableSeasons = seasons.filter(row => row.hasStats).map(row => row.season);
  const pageParams = await searchParams;
  const requestedSeason = parseSeasonId(firstValue(pageParams.season));
  const phase = parseSeasonPhase(firstValue(pageParams.phase));
  const selectedSeason =
    availableSeasons.find((season) => season.id === requestedSeason) ??
    availableSeasons[0];
  if (!selectedSeason) {
    notFound();
  }
  const log = await getCachedTeamGameLog(nhlTeamId, selectedSeason.id);
  if (!log) {
    notFound();
  }
  const games = log.games.filter(
    (game) => game.gameType === gameTypeForPhase(phase),
  );
  return {
    team: log.team,
    selectedSeason,
    phase,
    availableSeasons,
    games,
  } as const;
}

export function loadTeamGamesPage(...args: Parameters<typeof loadTeamGamesPageData>) {
  return withReadContext("teams/game-log", () => loadTeamGamesPageData(...args));
}
