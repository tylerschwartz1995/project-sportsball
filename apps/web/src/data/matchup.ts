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
  date: string;
  season: number;
  period: string | null;
  reversed: boolean;
  aCode: string;
  bCode: string;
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
  const params = [
    game.seasonId,
    game.gameType,
    [game.awayTeam.id, game.homeTeam.id],
    game.startTimeUtc,
  ];
  const [results, context, meetings] = await Promise.all([
    query<Result>(
      `
      SELECT s.team_id::int AS team, g.nhl_id::int AS game, g.game_date::text AS date,
        s.is_home AS home, COALESCE(ts.abbreviation, t.abbreviation) AS opponent,
        t.nhl_id AS opponent_id, s.score AS scored, o.score AS allowed,
        g.last_period_type AS period, m.x_goals_for::float8 AS xgf, m.x_goals_against::float8 AS xga
      FROM games g
      JOIN team_game_stats s ON s.game_id = g.id AND s.team_id = ANY($3)
      JOIN team_game_stats o ON o.game_id = g.id AND o.team_id <> s.team_id
      JOIN teams t ON t.id = o.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.id AND ts.season_id = g.season_id
      LEFT JOIN moneypuck_team_game_stats m ON m.game_id = g.id AND m.team_id = s.team_id AND m.situation = '5on5'
      WHERE g.season_id = $1 AND g.game_type = $2 AND g.start_time_utc < $4
        AND g.state IN ('FINAL', 'OFF') AND s.score IS NOT NULL AND o.score IS NOT NULL
      ORDER BY g.start_time_utc DESC, g.nhl_id DESC
    `,
      params,
    ),
    query<Context>(
      `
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
    `,
      [...params, game.gameDate],
    ),
    // Keep a and b in preview order even when the earlier venue was reversed.
    query<Meeting>(
      `
      SELECT g.nhl_id::int AS game, g.game_date::text AS date, g.season_id::int AS season,
        g.last_period_type AS period, a.is_home AS reversed,
        COALESCE(sa.abbreviation, ta.abbreviation) AS "aCode",
        COALESCE(sb.abbreviation, tb.abbreviation) AS "bCode",
        a.score AS "aGoals", b.score AS "bGoals",
        a.shots_on_goal AS "aShots", b.shots_on_goal AS "bShots",
        m.x_goals_for::float8 AS "aXg", m.x_goals_against::float8 AS "bXg"
      FROM games g
      JOIN team_game_stats a ON a.game_id = g.id AND a.team_id = $1
      JOIN team_game_stats b ON b.game_id = g.id AND b.team_id = $2
      JOIN teams ta ON ta.id = a.team_id
      JOIN teams tb ON tb.id = b.team_id
      LEFT JOIN team_seasons sa ON sa.team_id = a.team_id AND sa.season_id = g.season_id
      LEFT JOIN team_seasons sb ON sb.team_id = b.team_id AND sb.season_id = g.season_id
      LEFT JOIN moneypuck_team_game_stats m ON m.game_id = g.id AND m.team_id = a.team_id AND m.situation = '5on5'
      WHERE g.game_type = $3 AND g.start_time_utc < $4 AND g.state IN ('FINAL','OFF')
        AND a.score IS NOT NULL AND b.score IS NOT NULL
      ORDER BY g.start_time_utc DESC, g.nhl_id DESC
    `,
      [game.awayTeam.id, game.homeTeam.id, game.gameType, game.startTimeUtc],
    ),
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
