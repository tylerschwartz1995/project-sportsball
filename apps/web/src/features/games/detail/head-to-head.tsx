"use client";

import Link from "@/components/ui/exploration-link";
import { useUrlChoice } from "@/components/ui/use-shareable-state";
import type { GameSummary } from "@/contracts/game";
import type { Meeting } from "@/data/matchup";
import { Comparison } from "./comparison";
import { GameChoices } from "./game-choices";
import { summarizeMeetings } from "./meetings";

const ranges = ["season", "5", "10", "all"] as const;
const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function HeadToHead({
  game,
  meetings,
}: {
  game: GameSummary;
  meetings: Meeting[];
}) {
  const [range, setRange] = useUrlChoice("meetings", ranges, "season");
  const playoffs = game.gameType === 3;
  const rows =
    range === "season"
      ? meetings.filter((r) => r.season === game.seasonId)
      : range === "all"
        ? meetings
        : meetings.slice(0, Number(range));
  const stats = summarizeMeetings(rows, playoffs);
  const { aWins, bWins } = stats;
  const leader = aWins > bWins ? game.awayTeam : game.homeTeam;
  const phase = playoffs
    ? "playoff"
    : game.gameType === 1
      ? "preseason"
      : "regular-season";
  return (
    <div className="meetings">
      <h2>Head-to-Head</h2>
      <div className="game-choices">
        <GameChoices
          label={
            playoffs
              ? "Playoff Meetings"
              : game.gameType === 1
                ? "Preseason Meetings"
                : "Regular Season Meetings"
          }
          value={range}
          onChange={setRange}
          options={[
            ["season", "This Season"],
            ["5", "Last 5"],
            ["10", "Last 10"],
            ["all", "All Available"],
          ]}
        />
      </div>
      {!rows.length ? (
        <p role="status">
          No completed {phase} meetings{" "}
          {range === "season" ? "this season" : "on file"}.
        </p>
      ) : (
        <div className="meeting-results">
          <div>
            <h3 aria-live="polite">
              {aWins === bWins ? "Tied" : leader.abbreviation + " leads"}{" "}
              {Math.max(aWins, bWins)}–{Math.min(aWins, bWins)} · {rows.length}{" "}
              {rows.length === 1 ? "game" : "games"}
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
            <h3>Previous Meetings</h3>
            <ol key={range}>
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
                      <strong>{away}</strong>

                      <strong>
                        {left}–{right}
                      </strong>
                      <strong>{home}</strong>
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
