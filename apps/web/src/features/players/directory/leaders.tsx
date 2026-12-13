import Link from "@/components/ui/exploration-link";
import type { SeasonPhase } from "@/contracts/season-phase";
import type { listPlayerLeaders } from "@/data/players";
import { TeamLogo } from "@/features/teams/team-logo";

export function PlayerLeaders({ groups, seasonId, phase }: {
  groups: Awaited<ReturnType<typeof listPlayerLeaders>>;
  seasonId: number;
  phase: SeasonPhase;
}) {
  const available = groups.filter(group => group.players.length);
  if (!available.length) {
    return <p className="workspace-empty-state">No player leaders recorded for this season and phase.</p>;
  }

  return <>
    <nav className="leader-jumps" aria-label="Jump to leaders">
      {available.map(({ key, label }) => <a key={key} href={`#leaders-${key}`}>{label}</a>)}
    </nav>
    <div className="player-leaders">
      {available.map(({ key, label, players }) => {
        const type = key === "wins" ? "goalies" : "skaters";
        const params = new URLSearchParams({ season: String(seasonId), phase, type, sort: key, dir: "desc", view: "basic" });
        return (
          <section key={key} id={`leaders-${key}`} aria-label={label}>
            <header>
              <h2>{label}</h2>
              <Link navigation="top" href={`/players?${params}`} aria-label={`View all ${label.toLowerCase()} leaders`}>View all →</Link>
            </header>
            <ol>
              {players.map(player => (
                <li key={player.nhl_player_id} value={player.place}>
                  <span className="leader-place">{player.place}</span>
                  <Link className="leader-name" href={`/players/${player.nhl_player_id}?season=${seasonId}&phase=${phase}`}>
                    {player.player_name}
                  </Link>
                  {player.teams.map(team => (
                    <Link className="leader-club" key={team.nhlTeamId} aria-label={team.name} title={team.name}
                      href={`/teams/${team.nhlTeamId}?season=${seasonId}&phase=${phase}`}>
                      <TeamLogo {...team} size="tiny" decorative />
                    </Link>
                  ))}
                  <strong>{player.total}</strong>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  </>;
}
