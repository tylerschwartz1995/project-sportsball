import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { IntentLink } from "@/components/ui/intent-link";
import {
  seasonPhaseLabel
} from "@/contracts/season-phase";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { SeasonPicker } from "@/features/league/season-picker";
import { formatPlayerPosition } from "@/lib/player-position";
import type { loadPlayerGamesPage } from './loader';
import { GoalieGameTable, GoalieRecentForm, SkaterGameTable, SkaterRecentForm } from './sections';
export function PlayerGamesPageView({
  log,
  selectedSeason,
  phase,
  availableSeasons,
  pageSize,
  isGoalie,
  goalieGames,
  skaterGames,
  skaterPage,
  skaterSort,
  direction,
  goaliePage,
  goalieSort,
}: Awaited<ReturnType<typeof loadPlayerGamesPage>>) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="players" />

      <section className="game-log-page py-10">
        <IntentLink
          navigation="restore"
          href={`/players/${log.profile.nhlPlayerId}?season=${selectedSeason.id}&phase=${phase}`}
          className="workspace-return-link"
        >
          ← Back to Player
        </IntentLink>

        <div className="game-log-header mt-2 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-[var(--muted)]">
              {formatPlayerPosition(log.profile.position, "Player")} ·{" "}
              {seasonPhaseLabel(phase)}
            </p>
            <h1 className="mt-1 text-[var(--foreground)]">
              {log.profile.name} Game Log
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {selectedSeason.label} game-by-game traditional and advanced
              performance.
            </p>
          </div>
          <SeasonPicker
            seasons={availableSeasons}
            selectedSeasonId={selectedSeason.id}
            params={{ phase, perPage: pageSize }}
          />
        </div>

        <SeasonPhaseFilter
          active={phase}
          path={`/players/${log.profile.nhlPlayerId}/games`}
          params={{ season: selectedSeason.id }}
        />

        {!skaterGames.length && !goalieGames.length ? (
          <p className="mt-6 text-[var(--muted)]">No appearances recorded for this season and phase.</p>
        ) : isGoalie ? (
          <GoalieRecentForm games={goalieGames.slice(0, 10)} />
        ) : (
          <SkaterRecentForm games={skaterGames.slice(0, 10)} />
        )}

        {skaterGames.length > 0 ? (
          <SkaterGameTable
            gamePage={skaterPage}
            seasonId={selectedSeason.id}
            playerId={log.profile.nhlPlayerId}
            phase={phase}
            pageSize={pageSize}
            sort={skaterSort}
            direction={direction}
          />
        ) : null}

        {goalieGames.length > 0 ? (
          <GoalieGameTable
            gamePage={goaliePage}
            seasonId={selectedSeason.id}
            playerId={log.profile.nhlPlayerId}
            phase={phase}
            pageSize={pageSize}
            sort={goalieSort}
            direction={direction}
          />
        ) : null}
      </section>
    <NavigationComplete />
    </main>
  );
}
