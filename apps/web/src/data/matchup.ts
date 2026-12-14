import "server-only";
import { query } from "@/data/database";
import type { GameSummary } from "@/contracts/game";

type Result = {
  team: number;
  game: number;
  date: string;
  home: boolean;
  opponent: string;
  opponent_id: number;
  scored: number;
  allowed: number;
  period: string | null;
  xgf: number | null;
  xga: number | null;
};

export type Meeting = {
  game: number;
  period: string | null;
  aGoals: number;
  bGoals: number;
  aShots: number | null;
  bShots: number | null;
  aXg: number | null;
  bXg: number | null;
};

type Context = {
  team: number;
  division: string | null;
  rank: number | null;
  pp: number | null;
  pk: number | null;
  rest: number | null;
  standings_gp: number | null;
  special_gp: number | null;
};

export async function getMatchup(game: GameSummary) {
  // One round trip and one snapshot. The two season reads and the cross-season
  // series used to compete for three connections on a two-connection pool.
  const [{ results, context, meetings }] = await query<{
    results: Result[];
    context: Context[];
    meetings: Meeting[];
  }>(`
    WITH results AS (
      SELECT s.team_id::int AS team, g.nhl_id::int AS game, g.game_date::text AS date,
        s.is_home AS home, COALESCE(ts.abbreviation, t.abbreviation) AS opponent,
        t.nhl_id AS opponent_id, s.score AS scored, o.score AS allowed,
        g.last_period_type AS period, m.x_goals_for::float8 AS xgf, m.x_goals_against::float8 AS xga
      FROM games g
      JOIN team_game_stats s ON s.game_id = g.id AND s.team_id = ANY($3::bigint[])
      JOIN team_game_stats o ON o.game_id = g.id AND o.team_id <> s.team_id
      JOIN teams t ON t.id = o.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.id AND ts.season_id = g.season_id
      LEFT JOIN moneypuck_team_game_stats m ON m.game_id = g.id AND m.team_id = s.team_id AND m.situation = '5on5'
      WHERE g.season_id = $1 AND g.game_type = $2 AND g.start_time_utc < $4
        AND g.state IN ('FINAL', 'OFF') AND s.score IS NOT NULL AND o.score IS NOT NULL
      ORDER BY g.start_time_utc DESC, g.nhl_id DESC
    ), context AS (
      SELECT t.id::int AS team, st.division_name AS division, st.division_rank AS rank,
        st.games_played AS standings_gp, h.games_played AS special_gp,
        h.power_play_percentage::float8 AS pp, h.penalty_kill_percentage::float8 AS pk,
        $5::date - prior.game_date - 1 AS rest
      FROM teams t
      LEFT JOIN LATERAL (
        SELECT g.game_date FROM games g
        WHERE t.id IN (g.away_team_id, g.home_team_id) AND g.season_id = $1
          AND g.game_type = $2 AND g.start_time_utc < $4 AND g.state IN ('FINAL','OFF','FUT','PRE','LIVE','CRIT')
        ORDER BY g.start_time_utc DESC LIMIT 1
      ) prior ON true
      LEFT JOIN LATERAL (
        SELECT division_name, division_rank, games_played FROM official_standings_snapshots
        WHERE team_id = t.id AND season_id = $1 AND game_type = $2
          AND snapshot_date < $5::date
        ORDER BY snapshot_date DESC LIMIT 1
      ) st ON true
      LEFT JOIN historical_team_season_stats h ON h.nhl_team_id = t.nhl_id
        AND h.season_id = $1 AND h.game_type = $2
      WHERE t.id = ANY($3::bigint[])
    ), meetings AS (
      -- Keep the teams in preview order, even for a game at the opposite venue.
      SELECT g.nhl_id::int AS game, g.last_period_type AS period,
        a.score AS "aGoals", b.score AS "bGoals",
        a.shots_on_goal AS "aShots", b.shots_on_goal AS "bShots",
        m.x_goals_for::float8 AS "aXg", m.x_goals_against::float8 AS "bXg"
      FROM games g
      JOIN team_game_stats a ON a.game_id = g.id AND a.team_id = ($3::bigint[])[1]
      JOIN team_game_stats b ON b.game_id = g.id AND b.team_id = ($3::bigint[])[2]
      LEFT JOIN moneypuck_team_game_stats m ON m.game_id = g.id AND m.team_id = a.team_id AND m.situation = '5on5'
      WHERE g.game_type = $2 AND g.start_time_utc < $4 AND g.state IN ('FINAL','OFF')
        AND a.score IS NOT NULL AND b.score IS NOT NULL
      ORDER BY g.start_time_utc DESC, g.nhl_id DESC
      LIMIT 10
    )
    SELECT
      COALESCE((SELECT json_agg(results) FROM results), '[]') AS results,
      COALESCE((SELECT json_agg(context) FROM context), '[]') AS context,
      COALESCE((SELECT json_agg(meetings) FROM meetings), '[]') AS meetings
  `, [
    game.seasonId, game.gameType, [game.awayTeam.id, game.homeTeam.id],
    game.startTimeUtc, game.gameDate,
  ]);

  function summary(team: GameSummary["awayTeam"]) {
    const rows = results.filter((r) => r.team === team.id);
    const info = context.find((c) => c.team === team.id);
    const gp = rows.length;
    const points =
      gp && game.gameType === 2
        ? rows.reduce(
            (pts, r) =>
              pts +
              (r.scored > r.allowed
                ? 2
                : r.period === "OT" || r.period === "SO"
                  ? 1
                  : 0),
            0,
          )
        : null;
    // Season feeds have no game timestamps. Hide them when coverage differs.
    const special = gp && info?.special_gp === gp ? info : null;
    const sum = (key: "scored" | "allowed" | "xgf" | "xga") =>
      rows.reduce((total, row) => total + (row[key] ?? 0), 0);
    const total = sum("xgf") + sum("xga");
    return {
      division:
        gp && info?.standings_gp === gp && info.rank && info.division
          ? `#${info.rank} in ${info.division}`
          : null,
      recent: rows.slice(0, 5),
      points,
      pointsPct: points === null ? null : points / (2 * gp),
      gf: gp ? sum("scored") / gp : null,
      ga: gp ? sum("allowed") / gp : null,
      pp: special?.pp ?? null,
      pk: special?.pk ?? null,
      xg:
        total && rows.every((r) => r.xgf !== null && r.xga !== null)
          ? sum("xgf") / total
          : null,
      rest: info?.rest != null && info.rest >= 0 ? info.rest : null,
    };
  }
  return {
    meetings,
    away: summary(game.awayTeam),
    home: summary(game.homeTeam),
  };
}

export type Matchup = Awaited<ReturnType<typeof getMatchup>>;
