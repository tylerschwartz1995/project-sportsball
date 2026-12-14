import "server-only";

import type { StandingsEntry, StandingsRecord } from "@/contracts/standings";
import { query } from "@/data/database";

type Result = "W" | "L" | "OT";

function recentForm(results: Result[] | null) {
  if (!results?.length) return { lastTen: null, streak: null };
  const recent = results.slice(0, 10);
  const firstChange = results.findIndex(value => value !== results[0]);
  return {
    lastTen: {
      wins: recent.filter(value => value === "W").length,
      losses: recent.filter(value => value === "L").length,
      overtimeLosses: recent.filter(value => value === "OT").length,
    },
    streak: { result: results[0], length: firstChange < 0 ? results.length : firstChange },
  };
}

type StandingsRow = {
  snapshot_date: string;
  season_id: number;
  team_id: number;
  nhl_team_id: number;
  team_abbreviation: string;
  team_name: string;
  conference_name: string | null;
  division_name: string | null;
  games_played: number;
  wins: number;
  losses: number;
  overtime_losses: number;
  points: number;
  regulation_wins: number;
  regulation_plus_overtime_wins: number;
  goals_for: number;
  goals_against: number;
  goal_differential: number;
  point_percentage: number | null;
  league_rank: number;
  conference_rank: number | null;
  division_rank: number | null;
  wildcard_rank: number | null;
  clinch_indicator: string | null;
  outcomes: Result[] | null;
  home_record: StandingsRecord | null;
  away_record: StandingsRecord | null;
  matches_directory: boolean | null;
  directory_size: number;
};

export async function getStandings(seasonId: number): Promise<StandingsEntry[]> {
  return (await getStandingsSnapshot(seasonId)).standings;
}

// Read the season's results once, including the cutoff for historical snapshots.
// The Teams directory uses game-derived records, which can differ from NHL
// standings. Only reuse a snapshot when the entire membership and W-L-OTL agree.
export async function getStandingsSnapshot(seasonId: number) {
  const rows = await query<StandingsRow>(
    `
      WITH latest_snapshot AS (
        SELECT MAX(snapshot_date) AS snapshot_date
        FROM official_standings_snapshots
        WHERE season_id = $1 AND game_type = 2
      ), results AS MATERIALIZED (
        SELECT stats.team_id, game.start_time_utc, game.nhl_id, game.home_team_id = stats.team_id AS is_home,
          stats.score > opponent.score AS won,
          stats.score < opponent.score AS lost,
          COALESCE(game.last_period_type IN ('OT', 'SO'), false) AS overtime
        FROM games AS game
        JOIN team_game_stats AS stats ON stats.game_id = game.id
        JOIN team_game_stats AS opponent ON opponent.game_id = game.id AND opponent.team_id <> stats.team_id
        WHERE game.season_id = $1 AND game.game_type = 2
          AND game.state IN ('FINAL', 'OFF') AND game.game_date <= (SELECT snapshot_date FROM latest_snapshot)
          AND stats.score IS NOT NULL AND opponent.score IS NOT NULL
      )
      SELECT
        standings.snapshot_date::text AS snapshot_date,
        standings.season_id,
        team.id AS team_id,
        team.nhl_id AS nhl_team_id,
        COALESCE(team_season.abbreviation, team.abbreviation) AS team_abbreviation,
        COALESCE(team_season.full_name, team.name) AS team_name,
        standings.conference_name,
        standings.division_name,
        standings.games_played,
        standings.wins,
        standings.losses,
        standings.overtime_losses,
        standings.points,
        standings.regulation_wins,
        standings.regulation_plus_overtime_wins,
        standings.goals_for,
        standings.goals_against,
        standings.goal_differential,
        standings.point_percentage,
        standings.league_rank,
        standings.conference_rank,
        standings.division_rank,
        standings.wildcard_rank,
        standings.clinch_indicator,
        (SELECT COUNT(*)::integer FROM team_season_stats
          WHERE season_id = $1 AND game_type = 2) AS directory_size,
        (standings.wins, standings.losses, standings.overtime_losses) =
          (season.wins, season.regulation_losses, season.overtime_losses + season.shootout_losses)
          AS matches_directory,
        CASE WHEN verified.complete THEN records.home_record END AS home_record,
        CASE WHEN verified.complete THEN records.away_record END AS away_record,
        CASE WHEN verified.complete THEN records.outcomes END AS outcomes
      FROM official_standings_snapshots AS standings
      JOIN latest_snapshot
        ON latest_snapshot.snapshot_date = standings.snapshot_date
      JOIN teams AS team
        ON team.id = standings.team_id
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id
       AND team_season.season_id = standings.season_id
      LEFT JOIN team_season_stats AS season
        ON season.team_id = team.id
       AND season.season_id = standings.season_id
       AND season.game_type = 2
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::integer AS games,
          COUNT(*) FILTER (WHERE won)::integer AS wins,
          COUNT(*) FILTER (WHERE lost AND NOT overtime)::integer AS losses,
          COUNT(*) FILTER (WHERE lost AND overtime)::integer AS ot_losses,
          array_agg(CASE WHEN won THEN 'W' WHEN overtime THEN 'OT' ELSE 'L' END
            ORDER BY start_time_utc DESC, nhl_id DESC) AS outcomes,
          json_build_object(
            'wins', COUNT(*) FILTER (WHERE is_home AND won),
            'losses', COUNT(*) FILTER (WHERE is_home AND lost AND NOT overtime),
            'overtimeLosses', COUNT(*) FILTER (WHERE is_home AND lost AND overtime)
          ) AS home_record,
          json_build_object(
            'wins', COUNT(*) FILTER (WHERE NOT is_home AND won),
            'losses', COUNT(*) FILTER (WHERE NOT is_home AND lost AND NOT overtime),
            'overtimeLosses', COUNT(*) FILTER (WHERE NOT is_home AND lost AND overtime)
          ) AS away_record
        FROM results
        WHERE results.team_id = team.id
      ) AS records ON true
      CROSS JOIN LATERAL (
        SELECT records.games = standings.games_played
          AND records.wins = standings.wins AND records.losses = standings.losses
          AND records.ot_losses = standings.overtime_losses
          AND records.games = records.wins + records.losses + records.ot_losses AS complete
      ) AS verified
      WHERE standings.season_id = $1
        AND standings.game_type = 2
      ORDER BY standings.league_rank, team_name
    `,
    [seasonId],
  );

  const standings: StandingsEntry[] = rows.map((row) => ({
    snapshotDate: row.snapshot_date,
    seasonId: row.season_id,
    teamId: row.team_id,
    nhlTeamId: row.nhl_team_id,
    teamAbbreviation: row.team_abbreviation,
    teamName: row.team_name,
    conferenceName: row.conference_name,
    divisionName: row.division_name,
    gamesPlayed: row.games_played,
    wins: row.wins,
    losses: row.losses,
    overtimeLosses: row.overtime_losses,
    points: row.points,
    regulationWins: row.regulation_wins,
    regulationPlusOvertimeWins: row.regulation_plus_overtime_wins,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    goalDifferential: row.goal_differential,
    pointPercentage: row.point_percentage,
    leagueRank: row.league_rank,
    conferenceRank: row.conference_rank,
    divisionRank: row.division_rank,
    wildcardRank: row.wildcard_rank,
    clinchIndicator: row.clinch_indicator,
    ...recentForm(row.outcomes),
    homeRecord: row.home_record ?? null,
    awayRecord: row.away_record ?? null,
  }));
  const matchesDirectory = rows.length === rows[0]?.directory_size &&
    rows.every(row => row.matches_directory === true);
  return { standings, matchesDirectory };
}
