import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { WorkspacePageHeader } from "@/components/ui/workspace-primitives";
import { StatsTabs } from "@/components/ui/stats-tabs";
import Link from "@/components/ui/exploration-link";
import { SeasonPicker } from "@/features/league/season-picker";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { TeamStatsTable } from "@/features/teams/team-stats-table";
import { TeamLogo } from "../team-logo";
import type { loadTeamsPage } from "./loader";

type Directory = Awaited<ReturnType<typeof loadTeamsPage>>;

function TeamDirectory({ sortedTeams, ranks, phase }: Directory) {
  const groups = new Map<string, typeof sortedTeams>();
  for (const row of sortedTeams) {
    const standing = ranks.get(row.team.nhlTeamId);
    const label =
      standing?.divisionName ??
      standing?.conferenceName ??
      (ranks.size ? "Other teams" : "All teams");
    const group = groups.get(label) ?? [];
    group.push(row);
    groups.set(label, group);
  }
  const conference = (rows: typeof sortedTeams) =>
    ranks.get(rows[0].team.nhlTeamId)?.conferenceName;
  const ordered = [...groups].sort(
    ([left, a], [right, b]) =>
      (conference(a) ?? "Z").localeCompare(conference(b) ?? "Z") ||
      left.localeCompare(right),
  );
  return (
    <>
      {ordered.length > 1 && (
        <nav className="team-jumps" aria-label="Jump to group">
          {ordered.map(([label], index) => (
            <a key={label} href={`#group-${index}`}>
              {label}
            </a>
          ))}
        </nav>
      )}
      <div className="team-groups">
        {ordered.map(([label, rows], index) => (
          <section key={label} id={`group-${index}`}>
            <h2>
              {label}
              {conference(rows) && conference(rows) !== label && (
                <span>{conference(rows)} Conference</span>
              )}
            </h2>
            <ul>
              {rows.map(({ team, stats }) => (
                <li key={team.nhlTeamId}>
                  <Link
                    href={`/teams/${team.nhlTeamId}?season=${stats.seasonId}&phase=${phase}`}
                    data-team-code={team.abbreviation}
                    aria-label={team.name}
                  >
                    <TeamLogo {...team} size="compact" decorative />
                    <strong>{team.name}</strong>
                    <span>
                      {phase === "regular"
                        ? `${stats.wins}–${stats.regulationLosses}–${stats.overtimeLosses + stats.shootoutLosses}`
                        : `${stats.wins}–${stats.losses}`}
                    </span>
                    <span aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function TeamsPageView(props: Directory) {
  const { selectedSeason, seasons, sortedTeams, phase, browse } = props;
  const view = browse ? undefined : "basic";
  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="teams" />
      <section className="teams-directory py-8 sm:py-10">
        <WorkspacePageHeader
          eyebrow=""
          title="Teams"
          description=""
          action={
            <SeasonPicker
              seasons={seasons}
              selectedSeasonId={selectedSeason?.id}
              params={{ phase, view }}
            />
          }
        />
        {selectedSeason ? (
          <>
            <div className="workspace-context-navs">
              <StatsTabs
                subject="teams"
                browse={browse}
                seasonId={selectedSeason.id}
                phase={phase}
              />
              <SeasonPhaseFilter
                active={phase}
                path="/teams"
                params={{ season: selectedSeason.id, view }}
              />
            </div>
            {sortedTeams.length ? (
              browse ? (
                <TeamDirectory {...props} />
              ) : (
                <TeamStatsTable
                  rows={sortedTeams}
                  seasonId={selectedSeason.id}
                  phase={phase}
                />
              )
            ) : (
              <p className="workspace-empty-state">
                No team results are available for this season and phase.
              </p>
            )}
            <p className="workspace-table-note">Source: NHL game results.</p>
          </>
        ) : (
          <p className="workspace-empty-state">No team stats are available.</p>
        )}
      </section>
      <NavigationComplete />
    </main>
  );
}
