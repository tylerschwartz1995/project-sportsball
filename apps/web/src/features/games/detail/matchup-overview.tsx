import { Comparison } from "./comparison";
import { HeadToHead } from "./head-to-head";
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
        <Comparison
          game={game}
          rows={metrics
            .filter(
              ([key]) =>
                game.gameType === 2 ||
                (key !== "points" && key !== "pointsPct"),
            )
            .map(([key, label, format]) => [
              label,
              away[key],
              home[key],
              format,
              key !== "rest",
            ])}
        />
      </div>
      <div>
        <h2>Recent Form · Last 5</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Recent team={game.awayTeam} rows={away.recent} playoffs={playoffs} />
          <Recent team={game.homeTeam} rows={home.recent} playoffs={playoffs} />
        </div>
      </div>
      <HeadToHead game={game} meetings={matchup.meetings} />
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
