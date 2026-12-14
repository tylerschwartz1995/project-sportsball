import type { GameSummary } from "@/contracts/game";
import type { Meeting } from "@/data/matchup";
import { Comparison } from "./comparison";
import { summarizeMeetings } from "./meetings";

export function HeadToHead({
  game,
  meetings: rows,
}: {
  game: GameSummary;
  meetings: Meeting[];
}) {
  const playoffs = game.gameType === 3;
  const stats = summarizeMeetings(rows, playoffs);
  const { aWins, bWins, streak, latestWinner } = stats;
  const winner = latestWinner === "a" ? game.awayTeam : game.homeTeam;
  const leader = aWins > bWins ? game.awayTeam : game.homeTeam;
  const phase = playoffs
    ? "playoff"
    : game.gameType === 1
      ? "preseason"
      : "regular-season";
  return (
    <div className="meetings">
      <h2>
        Head-to-Head
        {rows.length > 0 &&
          ` · Last ${rows.length} ${phase} ${rows.length === 1 ? "game" : "games"}`}
      </h2>
      {!rows.length ? (
        <p>No completed {phase} meetings on file.</p>
      ) : (
        <div>
          <h3>
            {aWins === bWins ? "Tied" : leader.abbreviation + " leads"}{" "}
            {Math.max(aWins, bWins)}–{Math.min(aWins, bWins)}
            {" · "}
            {winner.abbreviation}{" "}
            {streak === 1
              ? "won the last meeting"
              : `won the last ${streak} meetings`}
          </h3>
          <Comparison
            game={game}
            records={[stats.aRecord, stats.bRecord]}
            rows={[
              ["Goals", stats.aGoals, stats.bGoals, "integer"],
              ["Goals / game", stats.aRate, stats.bRate, "rate"],
              ["5v5 xG%", stats.aShare, stats.bShare, "percent"],
              ["Shots / game", stats.aShots, stats.bShots, "rate"],
            ]}
          />
        </div>
      )}
    </div>
  );
}
