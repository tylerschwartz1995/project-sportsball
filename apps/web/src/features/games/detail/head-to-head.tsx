import Link from "@/components/ui/exploration-link";
import type { GameSummary } from "@/contracts/game";
import type { Meeting } from "@/data/matchup";
import { Comparison } from "./comparison";
import { summarizeMeetings } from "./meetings";

const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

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
        <div className="meeting-results">
          <div>
            <h3>
              {aWins === bWins ? "Tied" : leader.abbreviation + " leads"}{" "}
              {Math.max(aWins, bWins)}–{Math.min(aWins, bWins)}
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
          <section className="data-table-shell">
            <h3>
              {winner.abbreviation}{" "}
              {streak === 1
                ? "won the last meeting"
                : `won the last ${streak} meetings`}
            </h3>
            <ol aria-label="Previous meetings, newest first">
              {rows.map((r) => {
                const [away, home] = r.reversed
                  ? [r.bCode, r.aCode]
                  : [r.aCode, r.bCode];
                const [left, right] = r.reversed
                  ? [r.bGoals, r.aGoals]
                  : [r.aGoals, r.bGoals];
                return (
                  <li key={r.game}>
                    <Link
                      aria-label={`${date.format(new Date(r.date))}, ${away} ${left} at ${home} ${right} ${r.period ?? ""}`}
                      href={`/games/${r.game}?phase=${playoffs ? "playoffs" : "regular"}`}
                    >
                      <time dateTime={r.date}>
                        {date.format(new Date(r.date))}
                      </time>
                      {left > right ? (
                        <strong>{away}</strong>
                      ) : (
                        <span>{away}</span>
                      )}

                      <strong>
                        {left}–{right}
                      </strong>
                      {right > left ? (
                        <strong>{home}</strong>
                      ) : (
                        <span>{home}</span>
                      )}
                      <span>
                        {r.period === "OT" || r.period === "SO" ? r.period : ""}
                      </span>
                      <span aria-hidden="true">›</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
