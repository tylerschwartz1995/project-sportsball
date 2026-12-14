import { Fragment } from "react";
import Link from "@/components/ui/exploration-link";
import type { GameSummary, GameTeamSummary } from "@/contracts/game";
import type { Matchup } from "@/data/matchup";
import { TeamLogo } from "@/features/teams/team-logo";

const shortDate = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const metrics = [
  ["points", "Points", "integer"],
  ["pointsPct", "Points %", "percent"],
  ["gf", "Goals / game", "rate"],
  ["ga", "Goals against / game", "rate"],
  ["pp", "Power play", "percent"],
  ["pk", "Penalty kill", "percent"],
  ["xg", "5v5 xG%", "percent"],
  ["rest", "Rest days", "integer"],
] as const;

export function MatchupOverview({
  game,
  matchup,
}: {
  game: GameSummary;
  matchup: Matchup;
}) {
  const { away, home } = matchup;
  const playoffs = game.gameType === 3;
  return (
    <div className="pregame">
      <div>
        <h2>
          {playoffs ? "Playoff" : game.gameType === 1 ? "Preseason" : "Season"}{" "}
          Comparison
        </h2>
        <div className="data-table-shell">
          <table className="reference-team-comparison w-full table-fixed">
            <colgroup>
              <col style={{ width: "29%" }} />
              <col />
              <col style={{ width: "29%" }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" data-team-code={game.awayTeam.abbreviation}>
                  {game.awayTeam.abbreviation}
                </th>
                <th scope="col">
                  <span className="sr-only">Metric</span>
                </th>
                <th scope="col" data-team-code={game.homeTeam.abbreviation}>
                  {game.homeTeam.abbreviation}
                </th>
              </tr>
            </thead>
            <tbody>
              {metrics.map(([key, label, format]) => {
                if (
                  game.gameType !== 2 &&
                  (key === "points" || key === "pointsPct")
                )
                  return null;
                const a = away[key],
                  b = home[key];
                const display = (n: number | null) =>
                  n === null
                    ? "—"
                    : format === "percent"
                      ? (n * 100).toFixed(1) + "%"
                      : n.toFixed(format === "rate" ? 2 : 0);
                return (
                  <Fragment key={key}>
                    <tr>
                      <td>{display(a)}</td>
                      <th scope="row">{label}</th>
                      <td>{display(b)}</td>
                    </tr>
                    {a !== null &&
                      b !== null &&
                      a + b > 0 &&
                      key !== "rest" && (
                        <tr className="game-share" aria-hidden="true">
                          <td colSpan={3}>
                            <div>
                              <span
                                data-team-code={game.awayTeam.abbreviation}
                                style={{ width: `${(100 * a) / (a + b)}%` }}
                              />
                              <span
                                data-team-code={game.homeTeam.abbreviation}
                                style={{ width: `${(100 * b) / (a + b)}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h2>Recent Form · Last 5</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Recent team={game.awayTeam} rows={away.recent} playoffs={playoffs} />
          <Recent team={game.homeTeam} rows={home.recent} playoffs={playoffs} />
        </div>
      </div>
    </div>
  );
}

function Recent({
  team,
  rows,
  playoffs,
}: {
  team: GameTeamSummary;
  rows: Matchup["away"]["recent"];
  playoffs: boolean;
}) {
  const wins = rows.filter((r) => r.scored > r.allowed).length;
  const ot = playoffs
    ? 0
    : rows.filter(
        (r) => r.scored < r.allowed && (r.period === "OT" || r.period === "SO"),
      ).length;
  return (
    <section className="data-table-shell">
      <h3>
        <TeamLogo {...team} size="compact" decorative />
        {team.name}
        {rows.length > 0 && (
          <span>
            {wins}–{rows.length - wins - ot}
            {!playoffs && `–${ot}`}
          </span>
        )}
      </h3>
      {rows.length === 0 ? (
        <p>No completed games yet.</p>
      ) : (
        <ol>
          {rows.map((r) => (
            <li key={r.game}>
              <Link
                href={`/games/${r.game}?phase=${playoffs ? "playoffs" : "regular"}`}
              >
                <time dateTime={r.date}>
                  {shortDate.format(new Date(r.date))}
                </time>
                <span>{r.home ? "vs" : "@"}</span>
                <TeamLogo
                  nhlTeamId={r.opponent_id}
                  abbreviation={r.opponent}
                  size="tiny"
                  decorative
                />
                {r.opponent}
                <b data-win={r.scored > r.allowed}>
                  {r.scored > r.allowed ? "W" : "L"}
                </b>
                {r.scored}–{r.allowed}
                {(r.period === "OT" || r.period === "SO") && " " + r.period}
                <span aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
