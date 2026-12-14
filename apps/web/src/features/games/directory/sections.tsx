import Link from "@/components/ui/exploration-link";
import { formatGameState, type GameSummary } from "@/contracts/game";
import { LocalGameTime } from "@/features/games/local-game-time";
import { GameFrame } from "../detail/game-frame";
import { TeamGameRecord } from "@/features/teams/team-game-record";
import { TeamLogo } from "@/features/teams/team-logo";
import { finalLabel, hasFinalScore } from "./logic";

export function GameCard({ game }: { game: GameSummary }) {
  const finished = game.state === "FINAL" || game.state === "OFF";
  const completed = finished && hasFinalScore(game);
  const live = game.state === "LIVE" || game.state === "CRIT";
  const scheduled = game.state === "FUT" || game.state === "PRE";
  const status = completed
    ? finalLabel(game.lastPeriodType)
    : finished
      ? "Score unavailable"
      : formatGameState(game.state);
  const matchup = `${game.awayTeam.name} at ${game.homeTeam.name}`;
  const phase = game.gameType === 3 ? "playoffs" : "regular";

  return (
    <article className="slate-game" aria-label={matchup}>
      <div>
        {(["away", "home"] as const).map((side) => {
          const team = side === "away" ? game.awayTeam : game.homeTeam;
          const opponent = side === "away" ? game.homeTeam : game.awayTeam;
          const behind =
            completed &&
            team.score !== null &&
            opponent.score !== null &&
            team.score < opponent.score;
          const href = `/teams/${team.nhlTeamId}?season=${game.seasonId}&phase=${phase}`;
          return (
            <div
              key={side}
              className="slate-team"
              data-behind={behind || undefined}
            >
              <Link
                className="slate-crest"
                data-team-code={team.abbreviation}
                href={href}
                aria-label={`Open ${team.name} team page`}
              >
                <TeamLogo
                  nhlTeamId={team.nhlTeamId}
                  abbreviation={team.abbreviation}
                  name={team.name}
                  size="compact"
                  decorative
                  prominent
                />
              </Link>
              <div>
                <span className="sr-only">
                  {side === "away" ? "Away" : "Home"}{" "}
                </span>
                {completed || live || scheduled ? (
                  team.name
                ) : (
                  <Link href={href}>{team.name}</Link>
                )}
                {(completed || live) && (
                  <small>
                    {completed && <TeamGameRecord record={team.record} />}
                    {completed && " · "}
                    {team.shotsOnGoal === null
                      ? "Shots unavailable"
                      : `${team.shotsOnGoal} shots`}
                  </small>
                )}
              </div>
              {(completed || live) && <strong>{team.score ?? "–"}</strong>}
            </div>
          );
        })}
      </div>
      <div className="slate-status">
        {game.gameType === 3 && <small>Playoffs</small>}
        {completed || live || scheduled ? (
          <Link
            href={`/games/${game.nhlGameId}?phase=${phase}`}
            initialPage={<GameFrame game={game} />}
            aria-label={scheduled ? `Preview ${matchup}` : `${status}: ${matchup}, ${game.awayTeam.score ?? "–"} to ${game.homeTeam.score ?? "–"}. Open game`}
          >
            {scheduled ? "Preview" : status} <span aria-hidden="true">›</span>
          </Link>
        ) : (
          <span>{status}</span>
        )}
        <LocalGameTime value={game.startTimeUtc} />
      </div>
    </article>
  );
}
