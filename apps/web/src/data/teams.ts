import "server-only";

import type {
  TeamGoalieSplit,
  TeamIdentity,
  TeamSeasonDetail,
  TeamSeasonStats,
  TeamSeasonSummary,
  TeamSkaterSplit,
} from "@/contracts/team";
import { query } from "@/data/database";
import { seasonSummary, type SeasonRow } from "@/data/seasons";

type TeamStatsRow = {
  team_id: number;
  nhl_team_id: number;
  franchise_id: number | null;
  abbreviation: string;
  team_name: string;
  season_id: number;
  game_type: number;
  games_played: number;
  wins: number;
  losses: number;
  regulation_wins: number;
  overtime_wins: number;
  shootout_wins: number;
  regulation_losses: number;
  overtime_losses: number;
  shootout_losses: number;
  standings_points: number;
  goals_for: number;
  goals_against: number;
  shots_for: number;
  shots_against: number;
  shooting_percentage: number | null;
  save_percentage: number | null;
  faceoff_win_percentage: number | null;
  penalty_minutes: number | null;
  hits: number | null;
  power_play_percentage: number | null;
  penalty_kill_percentage: number | null;
};

type TeamSkaterRow = {
  nhl_player_id: number;
  player_name: string;
  position: string | null;
  games_played: number;
  goals: number | null;
  assists: number | null;
  points: number | null;
  plus_minus: number | null;
  penalty_minutes: number | null;
  hits: number | null;
  power_play_points: number | null;
  shots: number | null;
  on_ice_x_goals_percentage?: number | null;
  individual_x_goals?: number | null;
};

type TeamGoalieRow = {
  nhl_player_id: number;
  player_name: string;
  games_played: number;
  games_started: number | null;
  wins: number | null;
  losses: number | null;
  overtime_losses: number | null;
  goals_against_average: number | null;
  save_percentage: number | null;
  shutouts: number | null;
  goals_saved_above_expected_per_60?: number | null;
};

type TeamIdentityRow = {
  team_id: number;
  nhl_team_id: number;
  franchise_id: number | null;
  abbreviation: string;
  team_name: string;
};

const teamSeasonColumns = `
  SELECT
    team.id AS team_id,
    team.nhl_id AS nhl_team_id,
    team.franchise_id,
    COALESCE(team_season.abbreviation, team.abbreviation) AS abbreviation,
    COALESCE(team_season.full_name, team.name) AS team_name,
    stats.season_id,
    stats.game_type,
    stats.games_played,
    stats.wins,
    stats.losses,
    stats.regulation_wins,
    stats.overtime_wins,
    stats.shootout_wins,
    stats.regulation_losses,
    stats.overtime_losses,
    stats.shootout_losses,
    stats.standings_points,
    stats.goals_for,
    stats.goals_against,
    stats.shots_for,
    stats.shots_against,
    special_teams.power_play_percentage,
    special_teams.penalty_kill_percentage`;
const teamSeasonFrom = `
  FROM team_season_stats AS stats
  JOIN teams AS team
    ON team.id = stats.team_id
  LEFT JOIN historical_team_season_stats AS special_teams
    ON special_teams.nhl_team_id = team.nhl_id
   AND special_teams.season_id = stats.season_id
   AND special_teams.game_type = stats.game_type
  LEFT JOIN team_seasons AS team_season
    ON team_season.team_id = team.id
   AND team_season.season_id = stats.season_id`;

const teamSummarySelect = `${teamSeasonColumns}
${teamSeasonFrom}`;

// Keep the coverage checks common to single-team and league-wide reads.
const detailedTotals = `${teamSeasonColumns},
    CASE WHEN skaters.games = stats.games_played THEN skaters.goals / NULLIF(skaters.shots, 0)::double precision END AS shooting_percentage,
    CASE WHEN goalies.games = stats.games_played THEN goalies.saves / NULLIF(goalies.shots, 0)::double precision END AS save_percentage,
    CASE WHEN faceoffs.games = stats.games_played THEN faceoffs.wins / NULLIF(faceoffs.total, 0)::double precision END AS faceoff_win_percentage,
    CASE WHEN skaters.games = stats.games_played AND goalies.games = stats.games_played THEN (skaters.pim + goalies.pim)::integer END AS penalty_minutes,
    CASE WHEN skaters.games = stats.games_played THEN skaters.hits::integer END AS hits
${teamSeasonFrom}
  LEFT JOIN LATERAL (
    SELECT COUNT(DISTINCT game.id)::integer AS games,
      SUM(player.goals) AS goals, SUM(player.shots_on_goal) AS shots,
      SUM(player.penalty_minutes) AS pim, SUM(player.hits) AS hits
    FROM games AS game
    JOIN player_game_stats AS player ON player.game_id = game.id AND player.team_id = stats.team_id
    WHERE game.season_id = stats.season_id AND game.game_type = stats.game_type
      AND stats.team_id IN (game.home_team_id, game.away_team_id)
      AND game.state IN ('FINAL', 'OFF')
  ) AS skaters ON true
  LEFT JOIN LATERAL (
    SELECT COUNT(DISTINCT game.id)::integer AS games,
      SUM(goalie.saves) AS saves, SUM(goalie.shots_against) AS shots,
      SUM(goalie.penalty_minutes) AS pim
    FROM games AS game
    JOIN goalie_game_stats AS goalie ON goalie.game_id = game.id AND goalie.team_id = stats.team_id
    WHERE game.season_id = stats.season_id AND game.game_type = stats.game_type
      AND stats.team_id IN (game.home_team_id, game.away_team_id)
      AND game.state IN ('FINAL', 'OFF')
  ) AS goalies ON true`;

const teamStatsSelect = `${detailedTotals}
  LEFT JOIN LATERAL (
    SELECT COUNT(DISTINCT game.id)::integer AS games, COUNT(*) AS total,
      COUNT(*) FILTER (WHERE event.event_owner_team_id = stats.team_id) AS wins
    FROM games AS game
    JOIN game_events AS event ON event.game_id = game.id AND event.type_desc_key = 'faceoff'
      AND event.event_owner_team_id IN (game.home_team_id, game.away_team_id)
    WHERE game.season_id = stats.season_id AND game.game_type = stats.game_type
      AND stats.team_id IN (game.home_team_id, game.away_team_id)
      AND game.state IN ('FINAL', 'OFF')
  ) AS faceoffs ON true`;

// Bind the list of final games once. Count each game's valid draws once for
// both clubs and keep games with no recorded draws out of the coverage count.
const leagueStatsSelect = `${detailedTotals}
  LEFT JOIN (
    SELECT clubs.team_id, COUNT(*) AS games, SUM(draws.total)::bigint AS total,
      SUM(CASE WHEN clubs.team_id = game.home_team_id THEN draws.home_wins
               ELSE draws.total - draws.home_wins END)::bigint AS wins
    FROM games AS game
    JOIN LATERAL (
      SELECT COUNT(*) AS total,
        COUNT(*) FILTER (WHERE event.event_owner_team_id = game.home_team_id) AS home_wins
      FROM game_events AS event
      WHERE event.game_id = game.id AND event.type_desc_key = 'faceoff'
        AND event.event_owner_team_id IN (game.home_team_id, game.away_team_id)
    ) AS draws ON draws.total > 0
    CROSS JOIN LATERAL (VALUES (game.home_team_id), (game.away_team_id)) AS clubs(team_id)
    WHERE game.id = ANY(ARRAY(
      SELECT id FROM games
      WHERE season_id = $1 AND game_type = $2 AND state IN ('FINAL', 'OFF')
    ))
    GROUP BY clubs.team_id
  ) AS faceoffs ON faceoffs.team_id = stats.team_id
`;

// Both directories use the latest regular-season groupings. Only the record
// switches to playoff games. Leave teams without an official grouping visible.
export async function listTeamRecords(seasonId: number, gameType: number) {
  const rows = await query<TeamStatsRow & {
    conference_name: string | null;
    division_name: string | null;
    has_snapshot: boolean;
  }>(
    `
      ${teamSeasonColumns},
        standing.conference_name, standing.division_name,
        latest.snapshot_date IS NOT NULL AS has_snapshot
      ${teamSeasonFrom}
      CROSS JOIN (
        SELECT MAX(snapshot_date) AS snapshot_date
        FROM official_standings_snapshots
        WHERE season_id = $1 AND game_type = 2
      ) AS latest
      LEFT JOIN official_standings_snapshots AS standing
        ON standing.season_id = stats.season_id AND standing.game_type = 2
       AND standing.snapshot_date = latest.snapshot_date AND standing.team_id = stats.team_id
      WHERE stats.season_id = $1 AND stats.game_type = $2
      ORDER BY stats.standings_points DESC, stats.wins DESC, team_name
    `,
    [seasonId, gameType],
  );

  return rows.map((row) => ({
    team: mapTeamIdentity(row),
    stats: mapTeamStats(row),
    conference: row.conference_name,
    division: row.division_name ?? row.conference_name ?? (row.has_snapshot ? "Other teams" : "All teams"),
  }));
}

export async function listTeamsBySeason(seasonId: number, gameType = 2): Promise<TeamSeasonSummary[]> {
  const rows = await query<TeamStatsRow>(
    `
      ${leagueStatsSelect}
      WHERE stats.season_id = $1
        AND stats.game_type = $2
      ORDER BY stats.standings_points DESC, stats.wins DESC, team_name
    `,
    [seasonId, gameType],
  );

  return rows.map((row) => ({
    team: mapTeamIdentity(row),
    stats: mapTeamStats(row),
  }));
}

/** Profiles include upcoming schedules. Game logs require statistical coverage. */
export async function listTeamSeasons(nhlTeamId: number) {
  const rows = await query<SeasonRow & {
    has_stats: boolean;
    has_schedule: boolean;
  }>(
    `
      WITH club AS (SELECT id FROM teams WHERE nhl_id = $1),
      coverage AS (
        SELECT season_id, true AS stats
        FROM team_season_stats WHERE team_id = (SELECT id FROM club)
        UNION ALL
        SELECT DISTINCT season_id, false AS stats
        FROM games WHERE (SELECT id FROM club) IN (away_team_id, home_team_id)
      )
      SELECT season.id, season.start_year, season.end_year,
        BOOL_OR(coverage.stats) AS has_stats,
        EXISTS (SELECT 1 FROM games WHERE season_id = season.id) AS has_schedule
      FROM coverage
      JOIN seasons AS season ON season.id = coverage.season_id
      GROUP BY season.id
      ORDER BY season.id DESC
    `,
    [nhlTeamId],
  );
  return rows.map((row) => ({
    season: seasonSummary(row),
    hasStats: row.has_stats,
    hasSchedule: row.has_schedule,
  }));
}

export async function getTeamIdentityForSeason(
  nhlTeamId: number,
  seasonId: number,
): Promise<TeamIdentity | null> {
  const rows = await query<TeamIdentityRow>(
    `
      SELECT
        team.id::integer AS team_id,
        team.nhl_id::integer AS nhl_team_id,
        team.franchise_id,
        COALESCE(team_season.abbreviation, team.abbreviation) AS abbreviation,
        COALESCE(team_season.full_name, team.name) AS team_name
      FROM teams AS team
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id
       AND team_season.season_id = $2
      WHERE team.nhl_id = $1
      LIMIT 1
    `,
    [nhlTeamId, seasonId],
  );
  const row = rows[0];
  return row
    ? {
        id: row.team_id,
        nhlTeamId: row.nhl_team_id,
        franchiseId: row.franchise_id,
        abbreviation: row.abbreviation,
        name: row.team_name,
      }
    : null;
}

export async function getTeamSeasonDetail(
  nhlTeamId: number,
  seasonId: number,
  rosterGameType = 2,
  scope: "all" | "overview" | "skaters" | "goalies" = "all",
): Promise<TeamSeasonDetail | null> {
  // The official split remains authoritative even without MoneyPuck coverage.
  // Only the regular-season roster tabs display these three extra fields.
  const skaterMetrics = scope === "skaters" && rosterGameType === 2;
  const goalieMetrics = scope === "goalies" && rosterGameType === 2;
  const [statsRows, skaterRows, goalieRows] = await Promise.all([
    query<TeamStatsRow>(
      `
        ${scope === "all" ? teamStatsSelect : teamSummarySelect}
        WHERE team.nhl_id = $1
          AND stats.season_id = $2
        ORDER BY stats.game_type
      `,
      [nhlTeamId, seasonId],
    ),
    scope === "goalies" ? [] : query<TeamSkaterRow>(
      `
        SELECT
          player.nhl_id::integer AS nhl_player_id,
          player.display_name AS player_name,
          player.position,
          split.games_played,
          split.goals,
          split.assists,
          split.points,
          split.plus_minus,
          split.penalty_minutes,
          split.power_play_points,
          split.shots,
          ${skaterMetrics ? "mp.on_ice_x_goals_percentage, mp.individual_x_goals," : ""}
          ${scope === "overview" ? "NULL::integer" : `CASE WHEN totals.games = split.games_played
                 AND totals.reported = split.games_played
               THEN totals.hits END`} AS hits
        FROM official_skater_season_stats AS split
        ${skaterMetrics ? `LEFT JOIN moneypuck_skater_season_stats AS mp
          ON mp.team_id = split.team_id AND mp.player_id = split.player_id
         AND mp.season_id = split.season_id AND mp.situation = '5on5'` : ""}
        ${scope === "overview" ? "" : `LEFT JOIN (
          SELECT appearance.player_id, appearance.team_id,
                 COUNT(*) AS games, COUNT(appearance.hits) AS reported,
                 SUM(appearance.hits)::integer AS hits
          FROM player_game_stats AS appearance
          JOIN games AS game ON game.id = appearance.game_id
          JOIN teams AS club ON club.id = appearance.team_id
          WHERE club.nhl_id = $1 AND game.season_id = $2 AND game.game_type = $3
            AND game.state IN ('OFF', 'FINAL')
          GROUP BY appearance.player_id, appearance.team_id
        ) AS totals ON totals.player_id = split.player_id AND totals.team_id = split.team_id`}
        JOIN players AS player
          ON player.id = split.player_id
        JOIN teams AS team
          ON team.id = split.team_id
        WHERE team.nhl_id = $1
          AND split.season_id = $2
          AND split.game_type = $3
        ORDER BY split.points DESC NULLS LAST,
                 split.goals DESC NULLS LAST,
                 player.display_name
        ${scope === "overview" ? "LIMIT 5" : ""}
      `,
      [nhlTeamId, seasonId, rosterGameType],
    ),
    scope === "all" || scope === "goalies" ? query<TeamGoalieRow>(
      `
        SELECT
          player.nhl_id::integer AS nhl_player_id,
          player.display_name AS player_name,
          split.games_played,
          split.games_started,
          split.wins,
          split.losses,
          split.overtime_losses,
          split.goals_against_average,
          split.save_percentage,
          ${goalieMetrics ? `CASE WHEN mp.ice_time_seconds > 0
            THEN (mp.expected_goals_against - mp.goals_against) * 3600 / mp.ice_time_seconds
            END AS goals_saved_above_expected_per_60,` : ""}
          split.shutouts
        FROM official_goalie_season_stats AS split
        ${goalieMetrics ? `LEFT JOIN moneypuck_goalie_season_stats AS mp
          ON mp.team_id = split.team_id AND mp.player_id = split.player_id
         AND mp.season_id = split.season_id AND mp.situation = 'all'` : ""}
        JOIN players AS player
          ON player.id = split.player_id
        JOIN teams AS team
          ON team.id = split.team_id
        WHERE team.nhl_id = $1
          AND split.season_id = $2
          AND split.game_type = $3
        ORDER BY split.games_played DESC, player.display_name
      `,
      [nhlTeamId, seasonId, rosterGameType],
    ) : [],
  ]);

  const firstRow = statsRows[0];
  if (!firstRow) {
    return null;
  }

  const statsByType = new Map(
    statsRows.map((row) => [row.game_type, mapTeamStats(row)]),
  );

  return {
    team: mapTeamIdentity(firstRow),
    seasonId,
    regularSeason: statsByType.get(2) ?? null,
    playoffs: statsByType.get(3) ?? null,
    skaters: skaterRows.map(mapTeamSkater),
    goalies: goalieRows.map(mapTeamGoalie),
  };
}

export async function getTeamSeasonProfile(
  nhlTeamId: number,
  seasonId: number,
): Promise<TeamSeasonDetail | null> {
  const statsRows = await query<TeamStatsRow>(
    `
      ${teamSummarySelect}
      WHERE team.nhl_id = $1
        AND stats.season_id = $2
      ORDER BY stats.game_type
    `,
    [nhlTeamId, seasonId],
  );
  const firstRow = statsRows[0];
  if (!firstRow) return null;
  const statsByType = new Map(
    statsRows.map((row) => [row.game_type, mapTeamStats(row)]),
  );
  return {
    team: mapTeamIdentity(firstRow),
    seasonId,
    regularSeason: statsByType.get(2) ?? null,
    playoffs: statsByType.get(3) ?? null,
    skaters: [],
    goalies: [],
  };
}

function mapTeamIdentity(row: TeamStatsRow): TeamIdentity {
  return {
    id: row.team_id,
    nhlTeamId: row.nhl_team_id,
    franchiseId: row.franchise_id,
    abbreviation: row.abbreviation,
    name: row.team_name,
  };
}

function mapTeamStats(row: TeamStatsRow): TeamSeasonStats {
  return {
    seasonId: row.season_id,
    gameType: row.game_type,
    gamesPlayed: row.games_played,
    wins: row.wins,
    losses: row.losses,
    regulationWins: row.regulation_wins,
    overtimeWins: row.overtime_wins,
    shootoutWins: row.shootout_wins,
    regulationLosses: row.regulation_losses,
    overtimeLosses: row.overtime_losses,
    shootoutLosses: row.shootout_losses,
    standingsPoints: row.standings_points,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    shotsFor: row.shots_for,
    shotsAgainst: row.shots_against,
    shootingPercentage: row.shooting_percentage ?? null,
    savePercentage: row.save_percentage ?? null,
    faceoffWinPercentage: row.faceoff_win_percentage ?? null,
    penaltyMinutes: row.penalty_minutes ?? null,
    hits: row.hits ?? null,
    powerPlayPercentage: row.power_play_percentage ?? null,
    penaltyKillPercentage: row.penalty_kill_percentage ?? null,
  };
}

function mapTeamSkater(row: TeamSkaterRow): TeamSkaterSplit {
  return {
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    position: row.position,
    gamesPlayed: row.games_played,
    goals: row.goals,
    assists: row.assists,
    points: row.points,
    plusMinus: row.plus_minus,
    penaltyMinutes: row.penalty_minutes,
    hits: row.hits ?? null,
    powerPlayPoints: row.power_play_points ?? null,
    shots: row.shots ?? null,
    ...(row.individual_x_goals !== undefined && {
      individualExpectedGoals5on5: row.individual_x_goals,
      onIceExpectedGoalsPercentage5on5: row.on_ice_x_goals_percentage,
    }),
  };
}

function mapTeamGoalie(row: TeamGoalieRow): TeamGoalieSplit {
  return {
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    gamesPlayed: row.games_played,
    gamesStarted: row.games_started,
    wins: row.wins,
    losses: row.losses,
    overtimeLosses: row.overtime_losses,
    goalsAgainstAverage: row.goals_against_average,
    savePercentage: row.save_percentage,
    shutouts: row.shutouts,
    ...(row.goals_saved_above_expected_per_60 !== undefined && {
      goalsSavedAboveExpectedPer60: row.goals_saved_above_expected_per_60,
    }),
  };
}
