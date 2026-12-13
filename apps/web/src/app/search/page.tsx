import { NavigationComplete } from "@/components/shell/navigation-metrics";
import Link from "@/components/ui/exploration-link";
import { SiteHeader } from "@/components/shell/site-header";
import { formatSeasonLabel, parseSeasonId } from "@/contracts/season";
import { parseSeasonPhase } from "@/contracts/season-phase";
import { findPlayers, findTeams } from "@/data/player-search";
import { TeamLogo } from "@/features/teams/team-logo";
import { SearchForm } from "./search-form";
import "./search.css";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string; season?: string; phase?: string }>;
}) {
  const params = await searchParams;
  const term = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const season = parseSeasonId(typeof params.season === "string" ? params.season : null);
  const phase = typeof params.phase === "string" ? parseSeasonPhase(params.phase) : undefined;
  const [teams, players] = await Promise.all([findTeams(term, season), findPlayers(term)]);
  const context = new URLSearchParams();
  if (season) context.set("season", String(season));
  if (phase) context.set("phase", phase);
  const searching = term.length >= 2;
  const empty = !teams.length && !players.length;

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="search" />
      <section className="directory-search py-10">
        <h1>Search</h1>
        <SearchForm term={term} season={season ?? undefined} phase={phase} />
        <p id="search-help">Search teams and players across all seasons. Enter at least two characters.</p>
        <p className="sr-only" role="status">
          {searching && `Results for ${term}. ${teams.length} teams and ${players.length === 50 ? "at least " : ""}${players.length} players.`}
        </p>
        {empty && (
          <>
            {searching && <p className="search-empty">No matches for “{term}”. Try a surname or team abbreviation.</p>}
            <nav aria-label="Suggested searches" className="search-examples">
              <h2>Suggested searches</h2>
              {["MTL", "Connor McDavid", "Vancouver", "Wayne Gretzky"].map(name => {
                const query = new URLSearchParams(context);
                query.set("q", name);
                return <Link key={name} href={`/search?${query}`}>{name}</Link>;
              })}
            </nav>
          </>
        )}
        {teams.length > 0 && (
          <section aria-label="Team search results">
            <h2>Teams <span>{teams.length}</span></h2>
            <ul>
              {teams.map(team => (
                <li key={team.id}>
                  <Link href={`/teams/${team.id}?season=${team.season}`} className="reference-team-name" data-team-code={team.abbreviation}>
                    <TeamLogo nhlTeamId={team.id} name={team.name} abbreviation={team.abbreviation} size="tiny" decorative />
                    <strong>{team.name}</strong>
                    <span>{team.abbreviation} · {formatSeasonLabel(Math.floor(team.season / 10000), team.season % 10000)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {players.length > 0 && (
          <section aria-label="Player search results">
            <h2>Players <span>{players.length === 50 ? "First 50 matches" : players.length}</span></h2>
            <ul>
              {players.map(player => (
                <li key={player.id}>
                  <Link href={`/players/${player.id}?view=seasons`}>
                    <strong>{player.name}</strong>
                    <span>{player.position ?? "Player"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
      <NavigationComplete />
    </main>
  );
}
