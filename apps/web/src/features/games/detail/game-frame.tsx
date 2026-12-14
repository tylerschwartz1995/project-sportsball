import type { ReactNode } from "react";
import { formatGameState, type GameSummary } from "@/contracts/game";
import { SiteHeader } from "@/components/shell/site-header";
import Link, { ReturnLink } from "@/components/ui/exploration-link";
import { TeamGameRecord } from "@/features/teams/team-game-record";
import { TeamLogo } from "@/features/teams/team-logo";
import { LocalGameTime } from "../local-game-time";
import { finalLabel, formatDate, matchupColorsClash } from "./logic";

// The schedule already has these fields. Use exactly the same scoreboard
// during the transition and on a direct visit, including scheduled games.
export function GameFrame({ game, awayDivision, homeDivision, children }: {
  game: GameSummary;
  awayDivision?: ReactNode;
  homeDivision?: ReactNode;
  children?: ReactNode;
}) {
  const away = game.awayTeam.score;
  const home = game.homeTeam.score;
  const completed = game.state === "FINAL" || game.state === "OFF";
  const scheduled = game.state === "FUT" || game.state === "PRE";
  const decided = completed && away !== null && home !== null;
  return (
    <main className="game-detail mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="games" />

      <section className="py-10" data-alternate-away={matchupColorsClash(game.awayTeam.abbreviation, game.homeTeam.abbreviation) || undefined}>
        <ReturnLink
          fallback={`/games?season=${game.seasonId}&phase=${game.gameType === 3 ? "playoffs" : "regular"}&date=${game.gameDate}`}
        />

        <div className="workspace-game-hero reference-game-result">
          <div className="workspace-game-hero-meta">
            <span>
              {formatDate(game.gameDate)} · {game.gameType === 3 ? "Playoffs" : game.gameType === 1 ? "Preseason" : "Regular season"}
            </span>
            <h1 className="sr-only">
              {game.awayTeam.name} at {game.homeTeam.name}
            </h1>
            <strong>
              {completed
                ? finalLabel(game.lastPeriodType)
                : scheduled ? <LocalGameTime value={game.startTimeUtc} /> : formatGameState(game.state)}
            </strong>
          </div>

          <ScoreTeam team={game.awayTeam} scheduled={scheduled} division={awayDivision} gameType={game.gameType} seasonId={game.seasonId} winner={decided && away > home} />
          <ScoreTeam team={game.homeTeam} scheduled={scheduled} division={homeDivision} gameType={game.gameType} seasonId={game.seasonId} home winner={decided && home > away} />
        </div>

        {children}
      </section>
    </main>
  );
}

function ScoreTeam({
  scheduled,
  division,
  gameType,
  team,
  seasonId,
  home = false,
  winner,
}: {
  team: GameSummary["awayTeam"];
  seasonId: number;
  home?: boolean;
  winner: boolean;
  scheduled: boolean;
  division?: ReactNode;
  gameType: number;
}) {
  return (
    <Link className="game-side" data-away={!home || undefined} data-team-code={team.abbreviation} data-winner={winner || undefined}
      href={`/teams/${team.nhlTeamId}?season=${seasonId}${gameType === 3 ? "&phase=playoffs" : ""}`}>
      <TeamLogo {...team} size="compact" decorative />
      <div>
        <strong>{team.name}</strong>
        <div className="game-side-meta">
          <span>{home ? "Home" : "Away"}</span>
          {division}
          {!scheduled && team.score !== null && <TeamGameRecord record={team.record} />}
          {!scheduled && team.shotsOnGoal !== null && <span>{team.shotsOnGoal} shots</span>}
        </div>
      </div>
      {scheduled && <strong className="tabular-nums">{gameType === 3 ? `${team.record.wins}–${team.record.losses}` : <TeamGameRecord record={team.record} />}</strong>}
      {!scheduled && team.score !== null && <strong className="game-goals">{team.score}</strong>}
    </Link>
  );
}
