import "server-only";

import type { GameBoxScore, GameDateSummary, GameGoalieStats, GameSkaterStats, GameSummary, GameTeamTotals } from "@/contracts/game";

import { query } from "@/data/database";
import { seasonSummary, type SeasonRow } from "@/data/seasons";

type GameDateRow = {
  game_date: string;
  game_count: number;
  has_results: boolean;
};

type GameRow = {
  id: number;
  nhl_game_id: number;
  season_id: number;
  game_type: number;
  game_date: string;
  start_time_utc: string;
  state: string;
  last_period_type: string | null;
  away_team_id: number;
  away_nhl_team_id: number;
  away_abbreviation: string;
  away_name: string;
  away_wins: number;
  away_losses: number;
  away_overtime_losses: number;
  away_score: number | null;
  away_shots_on_goal: number | null;
  home_team_id: number;
  home_nhl_team_id: number;
  home_abbreviation: string;
  home_name: string;
  home_wins: number;
  home_losses: number;
  home_overtime_losses: number;
  home_score: number | null;
  home_shots_on_goal: number | null;
};

type GameSkaterRow = {
  team_id: number;
  nhl_player_id: number;
  player_name: string;
  sweater_number: number | null;
  position: string;
  goals: number;
  assists: number;
  points: number;
  plus_minus: number;
  penalty_minutes: number;
  hits: number;
  power_play_goals: number;
  shots_on_goal: number;
  faceoff_win_percentage: number | null;
  blocked_shots: number;
  giveaways: number;
  takeaways: number;
  shifts: number;
  time_on_ice_seconds: number | null;
};

type GameGoalieRow = {
  team_id: number;
  nhl_player_id: number;
  player_name: string;
  sweater_number: number | null;
  starter: boolean;
  decision: string | null;
  goals_against: number;
  shots_against: number;
  saves: number;
  save_percentage: number | null;
  even_strength_goals_against: number;
  even_strength_saves: number;
  power_play_goals_against: number;
  power_play_saves: number;
  shorthanded_goals_against: number;
  shorthanded_saves: number;
  time_on_ice_seconds: number | null;
};

type GameViewAvailabilityRow = {
  scoring: boolean;
  box_score: boolean;
  advanced: boolean;
};

function gameRecordJoin(side: "away" | "home"): string {
  return `
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (
          WHERE record_stats.score > record_opponent.score
        )::integer AS wins,
        COUNT(*) FILTER (
          WHERE record_stats.score < record_opponent.score
            AND NOT (
              record_game.game_type = 2
              AND COALESCE(record_game.last_period_type, 'REG') IN ('OT', 'SO')
            )
        )::integer AS losses,
        COUNT(*) FILTER (
          WHERE record_stats.score < record_opponent.score
            AND record_game.game_type = 2
            AND COALESCE(record_game.last_period_type, 'REG') IN ('OT', 'SO')
        )::integer AS overtime_losses
      FROM games AS record_game
      JOIN team_game_stats AS record_stats
        ON record_stats.game_id = record_game.id
       AND record_stats.team_id = game.${side}_team_id
      JOIN team_game_stats AS record_opponent
        ON record_opponent.game_id = record_game.id
       AND record_opponent.team_id <> record_stats.team_id
      WHERE record_game.season_id = game.season_id
        AND record_game.game_type = game.game_type
        AND record_game.state IN ('FINAL', 'OFF')
        AND record_stats.score IS NOT NULL
        AND record_opponent.score IS NOT NULL
        AND (record_game.start_time_utc, record_game.nhl_id)
          <= (game.start_time_utc, game.nhl_id)
    ) AS ${side}_record ON true
  `;
}

const gameColumns = `
  SELECT
    game.id::integer AS id,
    game.nhl_id::integer AS nhl_game_id,
    game.season_id,
    game.game_type,
    game.game_date::text AS game_date,
    game.start_time_utc::text AS start_time_utc,
    game.state,
    game.last_period_type,
    away_team.id::integer AS away_team_id,
    away_team.nhl_id AS away_nhl_team_id,
    COALESCE(away_team_season.abbreviation, away_team.abbreviation) AS away_abbreviation,
    COALESCE(away_team_season.full_name, away_team.name) AS away_name,
    COALESCE(away_record.wins, 0)::integer AS away_wins,
    COALESCE(away_record.losses, 0)::integer AS away_losses,
    COALESCE(away_record.overtime_losses, 0)::integer AS away_overtime_losses,
    away_stats.score AS away_score,
    away_stats.shots_on_goal AS away_shots_on_goal,
    home_team.id::integer AS home_team_id,
    home_team.nhl_id AS home_nhl_team_id,
    COALESCE(home_team_season.abbreviation, home_team.abbreviation) AS home_abbreviation,
    COALESCE(home_team_season.full_name, home_team.name) AS home_name,
    COALESCE(home_record.wins, 0)::integer AS home_wins,
    COALESCE(home_record.losses, 0)::integer AS home_losses,
    COALESCE(home_record.overtime_losses, 0)::integer AS home_overtime_losses,
    home_stats.score AS home_score,
    home_stats.shots_on_goal AS home_shots_on_goal
  FROM games AS game
  JOIN teams AS away_team
    ON away_team.id = game.away_team_id
  JOIN teams AS home_team
    ON home_team.id = game.home_team_id
  LEFT JOIN team_seasons AS away_team_season
    ON away_team_season.team_id = away_team.id
   AND away_team_season.season_id = game.season_id
  LEFT JOIN team_seasons AS home_team_season
    ON home_team_season.team_id = home_team.id
   AND home_team_season.season_id = game.season_id
  LEFT JOIN team_game_stats AS away_stats
    ON away_stats.game_id = game.id
   AND away_stats.team_id = game.away_team_id
  LEFT JOIN team_game_stats AS home_stats
    ON home_stats.game_id = game.id
   AND home_stats.team_id = game.home_team_id
`;

const gameSelect = `${gameColumns}
  ${gameRecordJoin("away")}
  ${gameRecordJoin("home")}
`;

// Computing the record from scratch for every row is expensive for a
// whole week. Use the team's schedule calculation, resetting each phase.
const scheduleSelect = `${gameColumns}
  LEFT JOIN records AS away_record ON away_record.game_id = game.id AND away_record.team_id = game.away_team_id
  LEFT JOIN records AS home_record ON home_record.game_id = game.id AND home_record.team_id = game.home_team_id
`;

function scheduleRecords(scope: "team" | "week") {
  const filter = scope === "team"
    ? "game.season_id = $2 AND game.game_type = $3"
    : "game.season_id = COALESCE($1, (SELECT MAX(id) FROM available))";
  return `records AS (
    SELECT game.id AS game_id, side.team_id,
      COUNT(*) FILTER (WHERE game.state IN ('FINAL', 'OFF') AND side.scored > side.allowed)
        OVER running AS wins,
      COUNT(*) FILTER (WHERE game.state IN ('FINAL', 'OFF') AND side.scored < side.allowed
        AND NOT (game.game_type = 2 AND COALESCE(game.last_period_type, 'REG') IN ('OT', 'SO')))
        OVER running AS losses,
      COUNT(*) FILTER (WHERE game.state IN ('FINAL', 'OFF') AND side.scored < side.allowed
        AND game.game_type = 2 AND COALESCE(game.last_period_type, 'REG') IN ('OT', 'SO'))
        OVER running AS overtime_losses
    FROM games AS game
    -- One indexed lookup covers both sides, including missing scores.
    CROSS JOIN LATERAL (
      SELECT MAX(score) FILTER (WHERE team_id = game.away_team_id) AS away,
             MAX(score) FILTER (WHERE team_id = game.home_team_id) AS home
      FROM team_game_stats WHERE game_id = game.id
    ) AS scores
    CROSS JOIN LATERAL (VALUES
      (game.away_team_id, scores.away, scores.home),
      (game.home_team_id, scores.home, scores.away)
    ) AS side(team_id, scored, allowed)
    WHERE ${filter}
    WINDOW running AS (PARTITION BY side.team_id, game.game_type ORDER BY game.start_time_utc, game.nhl_id
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
  )`;
}

type CalendarRow = { seasons: SeasonRow[]; days: GameDateRow[] };

const calendarSelect = `
    WITH available AS (
      SELECT id, start_year, end_year FROM seasons
      WHERE EXISTS (SELECT 1 FROM games WHERE season_id = seasons.id)
    ), days AS (
      SELECT
        game_date::text AS game_date,
        COUNT(*)::integer AS game_count,
        -- The game/team key is unique. Both scores must be present.
        BOOL_OR(state IN ('FINAL', 'OFF') AND (
          SELECT COUNT(score) = 2 FROM team_game_stats
          WHERE game_id = games.id AND team_id IN (games.away_team_id, games.home_team_id)
        )) AS has_results
      FROM games
      WHERE season_id = COALESCE($1, (SELECT MAX(id) FROM available))
        AND ($2::smallint IS NULL OR game_type = $2)
        AND (
          $3::integer IS NULL
          OR away_team_id = (SELECT id FROM teams WHERE nhl_id = $3)
          OR home_team_id = (SELECT id FROM teams WHERE nhl_id = $3)
        )
      GROUP BY game_date
    )
    SELECT
      COALESCE((SELECT json_agg(available ORDER BY id DESC) FROM available), '[]') AS seasons,
      COALESCE((SELECT json_agg(days ORDER BY game_date DESC) FROM days), '[]') AS days
`;

function mapCalendar(row: CalendarRow) {
  const gameDates: GameDateSummary[] = row.days.map(day => ({
    date: day.game_date,
    gameCount: day.game_count,
    hasResults: day.has_results,
  }));
  return { seasons: row.seasons.map(seasonSummary), gameDates };
}

export async function getGameCalendar(
  seasonId: number | null,
  gameType?: number,
  teamNhlId?: number,
) {
  const [row] = await query<CalendarRow>(calendarSelect, [seasonId, gameType ?? null, teamNhlId ?? null]);
  return mapCalendar(row);
}

/** Clamp to a season boundary before choosing the visible Monday–Sunday
 * week. An unavailable season must never cache a copy of the live season. */
export async function getGameSlate(seasonId: number | null, weekStart: string) {
  const [row] = await query<CalendarRow & { games: GameRow[] }>(
    `${calendarSelect},
      COALESCE((
        WITH week AS (
          SELECT date_trunc('week', GREATEST(
            MIN(game_date)::date, LEAST($4::date, MAX(game_date)::date)
          )::timestamp)::date AS monday
          FROM days
        ), ${scheduleRecords("week")}
        SELECT json_agg(slate) FROM (
          ${scheduleSelect}
          WHERE game.season_id = COALESCE($1, (SELECT MAX(id) FROM available))
            AND game.game_date BETWEEN (SELECT monday FROM week) AND (SELECT monday + 6 FROM week)
          ORDER BY game.start_time_utc, game.nhl_id
        ) AS slate
      ), '[]') AS games`,
    [seasonId, null, null, weekStart],
  );
  return { ...mapCalendar(row), games: row.games.map(mapGame) };
}

export async function getGamesByDate(
  seasonId: number,
  gameDate: string,
  gameType?: number,
): Promise<GameSummary[]> {
  const rows = await query<GameRow>(
    `
      ${gameSelect}
      WHERE game.season_id = $1
        AND game.game_date = $2::date
        AND ($3::smallint IS NULL OR game.game_type = $3)
      ORDER BY game.start_time_utc, game.nhl_id
    `,
    [seasonId, gameDate, gameType ?? null],
  );

  return rows.map(mapGame);
}

export async function getGameSummary(
  nhlGameId: number,
): Promise<GameSummary | null> {
  const rows = await query<GameRow>(
    `
      ${gameSelect}
      WHERE game.nhl_id = $1
    `,
    [nhlGameId],
  );
  return rows[0] ? mapGame(rows[0]) : null;
}

/** Header and available tabs share one snapshot on every game subview. */
export async function getGameHeader(nhlGameId: number) {
  const [row] = await query<GameRow & GameViewAvailabilityRow>(
    `
      SELECT game.*,
        EXISTS (
          SELECT 1
          FROM game_events AS event
          WHERE event.game_id = game.id
        ) AS scoring,
        (
          EXISTS (
            SELECT 1
            FROM player_game_stats AS skater
            WHERE skater.game_id = game.id
          ) OR EXISTS (
            SELECT 1
            FROM goalie_game_stats AS goalie
            WHERE goalie.game_id = game.id
          )
        ) AS box_score,
        EXISTS (
          SELECT 1
          FROM moneypuck_team_game_stats AS advanced
          WHERE advanced.game_id = game.id
        ) AS advanced
      FROM (${gameSelect} WHERE game.nhl_id = $1) AS game
    `,
    [nhlGameId],
  );
  if (!row) return null;
  return {
    game: mapGame(row),
    availability: { scoring: row.scoring, boxScore: row.box_score, advanced: row.advanced },
  };
}

/** One row per side in away/home order. Preserve missing box or faceoff coverage. */
export async function getGameTeamTotals(nhlGameId: number) {
  return query<GameTeamTotals>(
    `
      SELECT skaters.*, goalies.saves, draws.total AS "totalFaceoffs",
        CASE WHEN draws.total > 0 THEN draws.won END AS "faceoffsWon"
      FROM games AS game
      CROSS JOIN LATERAL (VALUES (game.away_team_id, false), (game.home_team_id, true)) AS side(id, home)
      CROSS JOIN LATERAL (
        SELECT SUM(hits)::int AS hits, SUM(blocked_shots)::int AS "blockedShots",
               SUM(penalty_minutes)::int AS "penaltyMinutes"
        FROM player_game_stats
        WHERE game_id = game.id AND team_id = side.id
      ) AS skaters
      CROSS JOIN LATERAL (
        SELECT SUM(saves)::int AS saves
        FROM goalie_game_stats
        WHERE game_id = game.id AND team_id = side.id
      ) AS goalies
      CROSS JOIN LATERAL (
        SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE owner.id = side.id)::int AS won
        FROM game_events AS event
        JOIN teams AS owner ON owner.id = event.event_owner_team_id
        WHERE event.game_id = game.id AND event.type_desc_key = 'faceoff'
          AND owner.nhl_id IS NOT NULL
      ) AS draws
      WHERE game.nhl_id = $1
      ORDER BY side.home
    `,
    [nhlGameId],
  );
}

export async function getTeamSchedule(
  nhlTeamId: number,
  seasonId: number,
  gameType: number,
): Promise<GameSummary[]> {
  const rows = await query<GameRow>(
    `
      WITH ${scheduleRecords("team")}
      ${scheduleSelect}
      WHERE game.season_id = $2
        AND game.game_type = $3
        AND (
          away_team.nhl_id = $1
          OR home_team.nhl_id = $1
        )
      ORDER BY game.start_time_utc, game.nhl_id
    `,
    [nhlTeamId, seasonId, gameType],
  );

  return rows.map(mapGame);
}

export async function getGameBoxScore(
  input: number | GameSummary,
): Promise<GameBoxScore | null> {
  const nhlGameId = typeof input === "number" ? input : input.nhlGameId;
  const [game, skaterRows, goalieRows] = await Promise.all([
    typeof input === "number" ? getGameSummary(input) : input,
    query<GameSkaterRow>(
      `
        SELECT
          stats.team_id,
          player.nhl_id::integer AS nhl_player_id,
          player.display_name AS player_name,
          stats.sweater_number,
          stats.position,
          stats.goals,
          stats.assists,
          stats.points,
          stats.plus_minus,
          stats.penalty_minutes,
          stats.hits,
          stats.power_play_goals,
          stats.shots_on_goal,
          stats.faceoff_win_percentage,
          stats.blocked_shots,
          stats.giveaways,
          stats.takeaways,
          stats.shifts,
          stats.time_on_ice_seconds
        FROM player_game_stats AS stats
        JOIN players AS player
          ON player.id = stats.player_id
        JOIN games AS game
          ON game.id = stats.game_id
        WHERE game.nhl_id = $1
        ORDER BY stats.team_id, stats.points DESC, stats.goals DESC,
                 player.display_name
      `,
      [nhlGameId],
    ),
    query<GameGoalieRow>(
      `
        SELECT
          stats.team_id,
          player.nhl_id::integer AS nhl_player_id,
          player.display_name AS player_name,
          stats.sweater_number,
          stats.starter,
          stats.decision,
          stats.goals_against,
          stats.shots_against,
          stats.saves,
          stats.save_percentage,
          stats.even_strength_goals_against,
          stats.even_strength_saves,
          stats.power_play_goals_against,
          stats.power_play_saves,
          stats.shorthanded_goals_against,
          stats.shorthanded_saves,
          stats.time_on_ice_seconds
        FROM goalie_game_stats AS stats
        JOIN players AS player
          ON player.id = stats.player_id
        JOIN games AS game
          ON game.id = stats.game_id
        WHERE game.nhl_id = $1
        ORDER BY stats.team_id, stats.starter DESC,
                 stats.time_on_ice_seconds DESC, player.display_name
      `,
      [nhlGameId],
    ),
  ]);

  if (!game) return null;
  return {
    ...game,
    awayTeam: {
      ...game.awayTeam,
      skaters: skaterRows
        .filter((player) => player.team_id === game.awayTeam.id)
        .map(mapGameSkater),
      goalies: goalieRows
        .filter((player) => player.team_id === game.awayTeam.id)
        .map(mapGameGoalie),
    },
    homeTeam: {
      ...game.homeTeam,
      skaters: skaterRows
        .filter((player) => player.team_id === game.homeTeam.id)
        .map(mapGameSkater),
      goalies: goalieRows
        .filter((player) => player.team_id === game.homeTeam.id)
        .map(mapGameGoalie),
    },
  };
}

function mapGame(row: GameRow): GameSummary {
  return {
    id: row.id,
    nhlGameId: row.nhl_game_id,
    seasonId: row.season_id,
    gameType: row.game_type,
    gameDate: row.game_date,
    startTimeUtc: row.start_time_utc,
    state: row.state,
    lastPeriodType: row.last_period_type,
    awayTeam: {
      id: row.away_team_id,
      nhlTeamId: row.away_nhl_team_id,
      abbreviation: row.away_abbreviation,
      name: row.away_name,
      record: {
        wins: row.away_wins,
        losses: row.away_losses,
        overtimeLosses: row.away_overtime_losses,
      },
      score: row.away_score,
      shotsOnGoal: row.away_shots_on_goal,
    },
    homeTeam: {
      id: row.home_team_id,
      nhlTeamId: row.home_nhl_team_id,
      abbreviation: row.home_abbreviation,
      name: row.home_name,
      record: {
        wins: row.home_wins,
        losses: row.home_losses,
        overtimeLosses: row.home_overtime_losses,
      },
      score: row.home_score,
      shotsOnGoal: row.home_shots_on_goal,
    },
  };
}

function mapGameSkater(row: GameSkaterRow): GameSkaterStats {
  return {
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    sweaterNumber: row.sweater_number,
    position: row.position,
    goals: row.goals,
    assists: row.assists,
    points: row.points,
    plusMinus: row.plus_minus,
    penaltyMinutes: row.penalty_minutes,
    hits: row.hits,
    powerPlayGoals: row.power_play_goals,
    shotsOnGoal: row.shots_on_goal,
    faceoffWinPercentage: row.faceoff_win_percentage,
    blockedShots: row.blocked_shots,
    giveaways: row.giveaways,
    takeaways: row.takeaways,
    shifts: row.shifts,
    timeOnIceSeconds: row.time_on_ice_seconds,
  };
}

function mapGameGoalie(row: GameGoalieRow): GameGoalieStats {
  return {
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    sweaterNumber: row.sweater_number,
    starter: row.starter,
    decision: row.decision,
    goalsAgainst: row.goals_against,
    shotsAgainst: row.shots_against,
    saves: row.saves,
    savePercentage: row.save_percentage,
    evenStrengthGoalsAgainst: row.even_strength_goals_against,
    evenStrengthSaves: row.even_strength_saves,
    powerPlayGoalsAgainst: row.power_play_goals_against,
    powerPlaySaves: row.power_play_saves,
    shorthandedGoalsAgainst: row.shorthanded_goals_against,
    shorthandedSaves: row.shorthanded_saves,
    timeOnIceSeconds: row.time_on_ice_seconds,
  };
}
