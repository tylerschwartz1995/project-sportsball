import Link from "@/components/ui/exploration-link";
import { TeamLogo, TeamLogoStack } from "@/features/teams/team-logo";
import type { loadGamesPage } from "./loader";

type Props = Pick<
  Awaited<ReturnType<typeof loadGamesPage>>,
  "standings" | "leaders" | "playoffs"
> & {
  season: { id: number; label: string };
};

export function SeasonSummary({ season, standings, leaders, playoffs }: Props) {
  if (!standings.length && !leaders.length) return null;
  const playerQuery = `season=${season.id}&phase=${playoffs ? "playoffs" : "regular"}`;
  return (
    <aside className="slate-summary" aria-label="Season summary">
      {leaders.length > 0 && (
        <section>
          <h2>Points leaders</h2>
          <p>
            {season.label} · {playoffs ? "Playoffs" : "Regular season"}
          </p>
          {leaders.map((player) => (
            <Link
              key={player.nhlPlayerId}
              href={`/players/${player.nhlPlayerId}?${playerQuery}`}
            >
              <TeamLogoStack teams={player.teams} size="tiny" />
              {player.name}
              <strong>{player.points} PTS</strong>
            </Link>
          ))}
          <Link href={`/players?${playerQuery}`}>All players →</Link>
        </section>
      )}
      {standings.length > 0 && (
        <section>
          <h2>League standings</h2>
          <p>Regular season · As of {standings[0].snapshotDate}</p>
          {standings.map((team) => (
            <Link
              key={team.nhlTeamId}
              href={`/teams/${team.nhlTeamId}?season=${season.id}&phase=regular`}
            >
              <TeamLogo
                abbreviation={team.teamAbbreviation}
                name={team.teamName}
                size="tiny"
                decorative
              />
              {team.teamName}
              <strong>{team.points} PTS</strong>
            </Link>
          ))}
          <Link href={`/standings?season=${season.id}`}>Full standings →</Link>
        </section>
      )}
    </aside>
  );
}
