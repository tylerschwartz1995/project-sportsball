"use client";

import { useLayoutEffect, useRef } from "react";
import { useDisplayedLocation } from "@/components/shell/tab-intent";
import { GamesReady, useExpiredSelection } from "../recent-page";
import { SiteHeader } from "@/components/shell/site-header";
import Link from "@/components/ui/exploration-link";
import {
  formatScheduleMonthDay,
  latestResultsDate,
  nearbyGameDates,
  scheduleWeek,
} from "@/lib/schedule-navigation";
import { GamePicker } from "@/features/games/game-picker";
import { SeasonPicker } from "@/features/league/season-picker";
import type { loadGamesPage } from "./loader";
import { GameCard } from "./sections";
export function GamesPageView({
  selectedSeason,
  selectedDate: initialDate,
  today,
  gameDates,
  seasons,
  weekGames,
}: Awaited<ReturnType<typeof loadGamesPage>>) {
  const search = new URLSearchParams(useDisplayedLocation().search);
  const week = initialDate ? scheduleWeek(initialDate) : [];
  function loaded(day: string) {
    // The calendar is sorted newest first. Boundary weeks can include
    // disabled days outside the season, which are distinct from off-days.
    return week.includes(day) && day >= gameDates[gameDates.length - 1].date && day <= gameDates[0].date;
  }
  const requested = search.get("date") ?? today;
  const selectedDate = loaded(requested) ? requested : initialDate;
  const visibleGames = weekGames.filter(game => game.gameDate === selectedDate);
  const until = useRef(0);
  const { refreshing, checkOnReturn } = useExpiredSelection(weekGames);
  useLayoutEffect(() => {
    until.current = performance.now() + 30_000;
    const clear = () => { until.current = 0; };
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [weekGames]);
  // Check freshness at the time of the click, including a restored home
  // screen. A miss goes through the same ordinary link as a different week.
  function local(target: URL) {
    const day = target.searchParams.get("date") ?? today;
    if (target.searchParams.get("season") !== String(selectedSeason?.id) || !loaded(day)) return false;
    if (performance.now() < until.current) return true;
    if (day === initialDate) checkOnReturn(target);
    return false;
  }
  const nearby =
    selectedDate && !visibleGames.length
      ? nearbyGameDates(gameDates, selectedDate)
      : null;
  const latest = latestResultsDate(gameDates);
  const inSeason =
    gameDates.some((day) => day.date <= today) &&
    gameDates.some((day) => day.date >= today);
  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="games" />

      <section className="py-10">
        <div className="slate-title">
          <h1>Games</h1>
          {selectedSeason && (
            <div>
              {latest && latest < today && (
                <Link
                  local={local}
                  className="slate-latest"
                  href={`/games?season=${selectedSeason.id}&date=${latest}`}
                  aria-current={selectedDate === latest ? "date" : undefined}
                >
                  Latest results
                </Link>
              )}
              {inSeason && (
                <Link
                  local={local}
                  href={`/games?season=${selectedSeason.id}`}
                  aria-current={selectedDate === today ? "date" : undefined}
                >
                  Today
                </Link>
              )}
            </div>
          )}
        </div>

        {selectedSeason && selectedDate && gameDates.length > 0 ? (
          <>
            <GamePicker
              key={selectedSeason.id}
              seasons={seasons}
              selectedSeasonId={selectedSeason.id}
              gameDates={gameDates}
              selectedDate={selectedDate}
              today={today}
              gameCount={visibleGames.length}
              local={local}
            />

            {refreshing ? <p role="status" className="workspace-empty-state">Refreshing games…</p> : visibleGames.length > 0 ? (
              <div className="slate-grid">
                {visibleGames.map((game) => (
                  <GameCard key={game.id} game={game} />
                ))}
              </div>
            ) : (
              <div className="slate-off-day">
                <h2>No games on {formatScheduleMonthDay(selectedDate)}</h2>
                <nav aria-label="Nearest game days">
                  {nearby?.previous && (
                    <Link
                      local={local}
                      href={`/games?season=${selectedSeason.id}&date=${nearby.previous}`}
                    >
                      ← {formatScheduleMonthDay(nearby.previous)}
                    </Link>
                  )}
                  {nearby?.next && (
                    <Link
                      local={local}
                      href={`/games?season=${selectedSeason.id}&date=${nearby.next}`}
                    >
                      {formatScheduleMonthDay(nearby.next)} →
                    </Link>
                  )}
                </nav>
              </div>
            )}
          </>
        ) : (
          <>
            <SeasonPicker
              seasons={seasons}
              selectedSeasonId={selectedSeason?.id}
              params={{}}
            />
            <div className="workspace-empty-state mt-10">
              <strong>No schedule is available.</strong>
              <span>
                The selected season does not have any available game dates.
              </span>
            </div>
          </>
        )}
      </section>
      {!refreshing && <GamesReady />}
    </main>
  );
}
