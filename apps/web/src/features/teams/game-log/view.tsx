"use client";

import { useGameLogOptions } from "@/components/ui/use-game-log-options";
import { paginate } from "@/lib/directory";
import { TableScroll } from "@/components/ui/table-scroll";
import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import Link from "@/components/ui/exploration-link";
import { IntentLink } from "@/components/ui/intent-link";
import { ResultNavigation } from "@/components/ui/result-navigation";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { seasonPhaseLabel } from "@/contracts/season-phase";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { SeasonPicker } from "@/features/league/season-picker";
import { TeamLogo } from "@/features/teams/team-logo";
import type { loadTeamGamesPage } from "./loader";
import { formatDate, parseTeamGameSort, resultClassName, sortTeamGames } from "./logic";
import { TeamGameRow } from "./sections";

export function TeamGamesPageView({
  team,
  selectedSeason,
  phase,
  availableSeasons,
  games,
}: Awaited<ReturnType<typeof loadTeamGamesPage>>) {
  const { requestedPage, pageSize, sort: requestedSort, direction } = useGameLogOptions();
  const sort = parseTeamGameSort(requestedSort);
  const gamePage = paginate(sortTeamGames(games, sort, direction), requestedPage, pageSize);
  const recentGames = games.slice(0, 10);

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="teams" />

      <section className="game-log-page py-10">
        <IntentLink
          navigation="restore"
          href={`/teams/${team.nhlTeamId}?season=${selectedSeason.id}&phase=${phase}&view=schedule`}
          className="workspace-return-link"
        >
          ← Back to Schedule
        </IntentLink>

        <div className="game-log-header mt-2 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-center gap-4">
            <TeamLogo {...team} size="compact" decorative />
            <div>
              <p className="text-sm text-[var(--muted)]">
                {team.abbreviation} · {seasonPhaseLabel(phase)}
              </p>
              <h1 className="mt-1 text-[var(--foreground)]">
                {team.name} Game Log
              </h1>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {selectedSeason.label} results, shot totals, and five-on-five
                expected-goal share.
              </p>
            </div>
          </div>
          <SeasonPicker
            seasons={availableSeasons}
            selectedSeasonId={selectedSeason.id}
            params={{ phase, perPage: pageSize }}
          />
        </div>

        <SeasonPhaseFilter
          active={phase}
          path={`/teams/${team.nhlTeamId}/games`}
          params={{ season: selectedSeason.id }}
        />

        {recentGames.length === 0 ? (
          <p className="mt-6 text-[var(--muted)]">No completed games recorded for this season and phase.</p>
        ) : (
          <section>
            <div>
              <h2>{recentGames.length === 1 ? "Last Game" : `Last ${recentGames.length} Games`}</h2>
            </div>
            <div
              className="flex flex-wrap gap-2"
              aria-label="Recent game results"
            >
              {recentGames.map((game) => (
                <Link
                  key={game.nhlGameId}
                  href={`/games/${game.nhlGameId}`}
                  title={`${formatDate(game.gameDate)}: ${game.isHome ? "vs" : "at"} ${game.opponent.name}, ${game.score}-${game.opponentScore}`}
                  className={`inline-flex h-11 min-w-11 items-center justify-center rounded-lg border px-3 text-sm font-semibold transition hover:-translate-y-0.5 ${resultClassName(game.result)}`}
                >
                  {game.result}
                </Link>
              ))}
            </div>
          </section>
        )}

        {gamePage.totalItems > 0 && (
          <section id="game-log-results">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2>{seasonPhaseLabel(phase)} Games</h2>
              <p className="text-sm text-[var(--muted)]">
                {gamePage.firstItem}–{gamePage.lastItem} of {gamePage.totalItems} completed games
              </p>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--table-background)]">
              <SortableTable secondaryColumns={[2, 11, 12]} initialExpanded={["type", "xGoalsFor", "xGoalsAgainst"].includes(sort)}
                defaultSortKey={sort} defaultDirection={direction} urlBacked="local" scrollTarget="game-log-results"
              >
                <TableScroll className="workspace-table-scroll-viewport">
                  <table className="mobile-team-log workspace-table workspace-table-dense workspace-sticky-table-header w-full min-w-[1120px] text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                        <SortableHeader
                          label="Date"
                          sortKey="date"
                          align="left"
                        />
                        <SortableHeader
                          label="Type"
                          sortKey="type"
                          align="left"
                        />
                        <SortableHeader
                          label="Venue"
                          sortKey="venue"
                          align="left"
                          defaultDirection="asc"
                        />
                        <SortableHeader
                          label="Opponent"
                          sortKey="opponent"
                          align="left"
                          defaultDirection="asc"
                        />
                        <SortableHeader
                          label="Result"
                          sortKey="result"
                          align="left"
                        />
                        <SortableHeader label="Score" sortKey="score" />
                        <SortableHeader label="SOG" sortKey="shots" />
                        <SortableHeader label="Opp SOG" sortKey="opponentShots" />
                        <SortableHeader label="Hits" sortKey="hits" description="Team hits across all situations in this game." />
                        <SortableHeader label="5v5 xG%" sortKey="xGoalsShare" />
                        <SortableHeader label="xGF" sortKey="xGoalsFor" />
                        <SortableHeader label="xGA" sortKey="xGoalsAgainst" />
                      </tr>
                    </thead>
                    <tbody>
                      {gamePage.items.map((game) => (
                        <TeamGameRow
                          key={game.nhlGameId}
                          game={game}
                          seasonId={selectedSeason.id}
                        />
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              </SortableTable>
            </div>
            <ResultNavigation
              local
              path={`/teams/${team.nhlTeamId}/games`}
              params={{ season: selectedSeason.id, phase, sort, direction }}
              currentPage={gamePage.currentPage}
              totalPages={gamePage.totalPages}
              firstItem={gamePage.firstItem}
              lastItem={gamePage.lastItem}
              totalItems={gamePage.totalItems}
              pageSize={pageSize}
              scrollTarget="game-log-results"
            />
            <p className="mt-3 text-xs text-[var(--muted)]">
              Advanced columns are five-on-five MoneyPuck metrics. A dash means
              that provider coverage is unavailable for that game.
            </p>
          </section>
        )}
      </section>
      <NavigationComplete />
    </main>
  );
}
