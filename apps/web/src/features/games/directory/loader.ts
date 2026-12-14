import { withReadContext } from "@/data/read-context";
import { parseGameDate } from "@/contracts/game";
import { parseSeasonId } from "@/contracts/season";
import { getGameSlate } from "@/data/performance-cache";
import { resolveScheduleDate, scheduleDay, scheduleWeek } from "@/lib/schedule-navigation";
import { redirect } from "next/navigation";
import "server-only";
import { firstValue, type GamesPageProps } from "./logic";

async function loadGamesPageData({ searchParams }: GamesPageProps) {
  const requested = await searchParams;
  const requestedSeason = firstValue(requested.season);
  const parsedSeason = parseSeasonId(requestedSeason);
  const requestedDateValue = firstValue(requested.date);
  const today = scheduleDay(new Date());
  const date = parseGameDate(requestedDateValue) ?? today;
  const monday = scheduleWeek(date)[0];
  const slate = await getGameSlate(parsedSeason, monday);
  const requestedOption = slate.seasons.find(row => row.id === parsedSeason);
  const { seasons, gameDates, games } = parsedSeason !== null && !requestedOption
    ? await getGameSlate(null, monday)
    : slate;
  const selectedSeason = requestedOption ?? seasons[0];
  const selectedDate = resolveScheduleDate(date, gameDates);
  if (
    selectedSeason &&
    selectedDate &&
    requestedDateValue &&
    selectedDate !== requestedDateValue
  ) {
    const search = new URLSearchParams({
      season: String(selectedSeason.id),
      date: selectedDate,
    });
    redirect(`/games?${search.toString()}`);
  }
  return {
    selectedSeason,
    selectedDate,
    today,
    gameDates,
    seasons,
    weekGames: games,
  } as const;
}

export function loadGamesPage(...args: Parameters<typeof loadGamesPageData>) {
  return withReadContext("games/directory", () => loadGamesPageData(...args));
}
