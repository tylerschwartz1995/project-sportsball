import type { MouseEventHandler, ReactNode } from "react";
import type { SeasonSummary } from "@/contracts/season";
import type { SeasonPhase } from "@/contracts/season-phase";
import { SiteHeader } from "@/components/shell/site-header";
import { WorkspacePageHeader } from "@/components/ui/workspace-primitives";
import { StatsTabs } from "@/components/ui/stats-tabs";
import Link from "@/components/ui/exploration-link";
import { SeasonPicker } from "@/features/league/season-picker";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { TeamLogo } from "../team-logo";

type Directory = {
  seasonId: number | undefined;
  seasons: SeasonSummary[];
  phase: SeasonPhase;
};
export type BrowseProps = Directory & {
  seasonId: number;
  teams: {
    nhlTeamId: number;
    name: string;
    abbreviation: string;
    division: string;
    conference?: string | null;
    record: string;
  }[];
};

type BrowseView = BrowseProps & {
  jump?: { href: string; onClick: MouseEventHandler<HTMLAnchorElement> };
};

function TeamDirectory({ teams, seasonId, phase, jump }: BrowseView) {
  const groups = new Map<string, typeof teams>();
  for (const team of teams) {
    const group = groups.get(team.division) ?? [];
    group.push(team);
    groups.set(team.division, group);
  }
  const conference = (rows: typeof teams) => rows[0].conference;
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
            <a key={label} href={`${jump?.href ?? ""}#group-${index}`} onClick={jump?.onClick}>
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
              {rows.map(team => (
                <li key={team.nhlTeamId}>
                  <Link
                    href={`/teams/${team.nhlTeamId}?season=${seasonId}&phase=${phase}`}
                    data-team-code={team.abbreviation}
                    aria-label={team.name}
                  >
                    <TeamLogo {...team} size="compact" decorative />
                    <strong>{team.name}</strong>
                    <span>{team.record}</span>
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

export function TeamsPageView(props: BrowseView | (Directory & { children?: ReactNode })) {
  const { seasonId, seasons, phase } = props;
  const browse = "teams" in props;
  const content = browse
    ? (props.teams.length ? <TeamDirectory {...props} /> : null)
    : props.children;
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
              action="/teams"
              seasons={seasons}
              selectedSeasonId={seasonId}
              params={{ phase, view }}
            />
          }
        />
        {seasonId ? (
          <>
            <div className="workspace-context-navs">
              <StatsTabs
                subject="teams"
                browse={browse}
                seasonId={seasonId}
                phase={phase}
              />
              <SeasonPhaseFilter
                active={phase}
                path="/teams"
                params={{ season: seasonId, view }}
              />
            </div>
            {content ?? (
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
    </main>
  );
}
