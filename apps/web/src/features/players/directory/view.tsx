import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { PlayerLeaders } from "./leaders";
import type { loadPlayersPage } from "./loader";
import { PlayerDirectoryTable } from "./player-table";
import { DirectoryHeader } from "./sections";

export function PlayersPageView({
  leaders,
  selectedSeason,
  ...data
}: Awaited<ReturnType<typeof loadPlayersPage>>) {
  return (
    <main className="player-directory mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="players" />
      <section className="py-10">
        {selectedSeason && !leaders ? (
          <PlayerDirectoryTable {...data} selectedSeason={selectedSeason} />
        ) : (
          <>
            <DirectoryHeader
              selectedSeason={selectedSeason}
              seasons={data.seasons}
              phase={data.phase}
              category={data.category}
              params={{ view: "leaders", phase: data.phase }}
            />
            {selectedSeason && leaders ? (
              <PlayerLeaders groups={leaders} seasonId={selectedSeason.id} phase={data.phase} />
            ) : (
              <div className="mt-10 rounded-2xl border border-[color-mix(in_srgb,var(--warning)_42%,var(--border))] bg-[var(--warning-soft)] p-6 text-[var(--warning)]">
                No player statistics are available for this season.
              </div>
            )}
          </>
        )}
      </section>
      <NavigationComplete />
    </main>
  );
}
