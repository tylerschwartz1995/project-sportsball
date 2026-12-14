import { withReadContext } from "@/data/read-context";
import { parseGameDate } from "@/contracts/game";
import { parseSeasonId } from "@/contracts/season";
import { getGamesByDate, getGameCalendar } from "@/data/performance-cache";
import { resolveScheduleDate, scheduleDay } from "@/lib/schedule-navigation";
import { redirect } from "next/navigation";
import "server-only";
import { firstValue, type GamesPageProps } from "./logic";

async function loadGamesPageData({ searchParams }: GamesPageProps) {
  const requested = await searchParams;
  const requestedSeason = firstValue(requested.season);
  const parsedSeason = parseSeasonId(requestedSeason);
  const calendar = await getGameCalendar(parsedSeason);
  const requestedOption = calendar.seasons.find(row => row.id === parsedSeason);
  const { seasons, gameDates } = parsedSeason !== null && !requestedOption
    ? await getGameCalendar(null)
    : calendar;
  const selectedSeason = requestedOption ?? seasons[0];
  const requestedDateValue = firstValue(requested.date);
  const today = scheduleDay(new Date());
  const selectedDate = resolveScheduleDate(
    parseGameDate(requestedDateValue) ?? today,
    gameDates,
  );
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
  const games =
    selectedSeason && selectedDate && gameDates.some(day => day.date === selectedDate)
      ? await getGamesByDate(selectedSeason.id, selectedDate)
      : [];
  return {
    selectedSeason,
    selectedDate,
    today,
    gameDates,
    seasons,
    visibleGames: games,
  } as const;
}

export function loadGamesPage(...args: Parameters<typeof loadGamesPageData>) {
  return withReadContext("games/directory", () => loadGamesPageData(...args));
}
