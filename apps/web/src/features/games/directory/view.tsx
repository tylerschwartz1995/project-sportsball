import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import Link from "@/components/ui/exploration-link";
import {
  formatScheduleMonthDay,
  latestResultsDate,
  nearbyGameDates,
} from "@/lib/schedule-navigation";
import { GamePicker } from "@/features/games/game-picker";
import { SeasonPicker } from "@/features/league/season-picker";
import type { loadGamesPage } from "./loader";
import { SeasonSummary } from "./season-summary";
import { GameCard } from "./sections";
export function GamesPageView({
  selectedSeason,
  selectedDate,
  gameDates,
  seasons,
  visibleGames,
  standings,
  leaders,
  playoffs,
}: Awaited<ReturnType<typeof loadGamesPage>>) {
  const nearby =
    selectedDate && !visibleGames.length
      ? nearbyGameDates(gameDates, selectedDate)
      : null;
  const latest = latestResultsDate(gameDates);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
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
                  className="slate-latest"
                  href={`/games?season=${selectedSeason.id}&date=${latest}`}
                  aria-current={selectedDate === latest ? "date" : undefined}
                >
                  Latest results
                </Link>
              )}
              {inSeason && (
                <Link
                  href={`/games?season=${selectedSeason.id}&date=${today}`}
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
              gameCount={visibleGames.length}
            />

            <div className="slate-layout">
              {visibleGames.length > 0 ? (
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
                        href={`/games?season=${selectedSeason.id}&date=${nearby.previous}`}
                      >
                        ← {formatScheduleMonthDay(nearby.previous)}
                      </Link>
                    )}
                    {nearby?.next && (
                      <Link
                        href={`/games?season=${selectedSeason.id}&date=${nearby.next}`}
                      >
                        {formatScheduleMonthDay(nearby.next)} →
                      </Link>
                    )}
                  </nav>
                </div>
              )}
              <SeasonSummary
                season={selectedSeason}
                standings={standings}
                leaders={leaders}
                playoffs={playoffs}
              />
            </div>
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
      <NavigationComplete />
    </main>
  );
}
