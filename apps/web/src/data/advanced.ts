import "server-only";
import { seasonTeamRates, playoffTeamRates } from "./team-rate-sql";
import { perSixty } from "@/lib/per-sixty";

import type {
  MoneyPuckTeamSeason,
  MoneyPuckTeamSituation,
} from "@/contracts/advanced";
import type { TeamIdentity } from "@/contracts/team";
import { query } from "@/data/database";

type TeamSituationRow = {
  pdo: number | null;
  team_id: number;
  nhl_team_id: number;
  franchise_id: number | null;
  abbreviation: string;
  team_name: string;
  season_id: number;
  situation: string;
  games_played: number;
  ice_time_seconds: number;
  hits: number | null;
  high_danger_x_goals_for: number | null;
  high_danger_x_goals_against: number | null;
  x_goals_percentage: number | null;
  corsi_percentage: number | null;
  fenwick_percentage: number | null;
  x_goals_for: number | null;
  x_goals_against: number | null;
  goals_for: number | null;
  goals_against: number | null;
  shot_attempts_for: number | null;
  shot_attempts_against: number | null;
};

const situationOrder = `
  CASE stats.situation
    WHEN 'all' THEN 1
    WHEN '5on5' THEN 2
    WHEN '5on4' THEN 3
    WHEN '4on5' THEN 4
    ELSE 5
  END
`;

export async function getMoneyPuckTeamSeason(
  nhlTeamId: number,
  seasonId: number,
  gameType = 2,
): Promise<MoneyPuckTeamSeason | null> {
  const rows = await query<TeamSituationRow>(
    gameType === 2
      ? `
      SELECT
        team.id AS team_id,
        team.nhl_id AS nhl_team_id,
        team.franchise_id,
        COALESCE(team_season.abbreviation, team.abbreviation) AS abbreviation,
        COALESCE(team_season.full_name, team.name) AS team_name,
        stats.season_id,
        stats.situation,
        stats.games_played,
        stats.ice_time_seconds,
        (stats.metrics->>'highDangerxGoalsFor')::double precision AS high_danger_x_goals_for,
        (stats.metrics->>'highDangerxGoalsAgainst')::double precision AS high_danger_x_goals_against,
        stats.x_goals_percentage,
        stats.corsi_percentage,
        stats.fenwick_percentage,
        stats.x_goals_for,
        stats.x_goals_against,
        stats.goals_for,
        stats.goals_against,
        stats.shot_attempts_for,
        stats.shot_attempts_against,
        ${seasonTeamRates}
      FROM moneypuck_team_season_stats AS stats
      JOIN teams AS team
        ON team.id = stats.team_id
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id
       AND team_season.season_id = stats.season_id
      WHERE team.nhl_id = $1
        AND stats.season_id = $2
      ORDER BY ${situationOrder}
    `
      : `
      SELECT
        team.id AS team_id,
        team.nhl_id AS nhl_team_id,
        team.franchise_id,
        COALESCE(team_season.abbreviation, team.abbreviation) AS abbreviation,
        COALESCE(team_season.full_name, team.name) AS team_name,
        game.season_id,
        stats.situation,
        COUNT(DISTINCT stats.game_id)::integer AS games_played,
        SUM(stats.ice_time_seconds) AS ice_time_seconds,
        CASE
          WHEN SUM(stats.x_goals_for + stats.x_goals_against) = 0 THEN NULL
          ELSE SUM(stats.x_goals_for) /
            SUM(stats.x_goals_for + stats.x_goals_against)
        END AS x_goals_percentage,
        CASE
          WHEN SUM(stats.shot_attempts_for + stats.shot_attempts_against) = 0
            THEN NULL
          ELSE SUM(stats.shot_attempts_for) /
            SUM(stats.shot_attempts_for + stats.shot_attempts_against)
        END AS corsi_percentage,
        CASE
          WHEN SUM(stats.ice_time_seconds) = 0 THEN NULL
          ELSE SUM(stats.fenwick_percentage * stats.ice_time_seconds) /
            SUM(stats.ice_time_seconds)
        END AS fenwick_percentage,
        CASE WHEN COUNT(*) = COUNT(stats.high_danger_x_goals_for) THEN SUM(stats.high_danger_x_goals_for) END AS high_danger_x_goals_for,
        CASE WHEN COUNT(*) = COUNT(stats.high_danger_x_goals_against) THEN SUM(stats.high_danger_x_goals_against) END AS high_danger_x_goals_against,
        SUM(stats.x_goals_for) AS x_goals_for,
        SUM(stats.x_goals_against) AS x_goals_against,
        SUM(stats.goals_for) AS goals_for,
        SUM(stats.goals_against) AS goals_against,
        SUM(stats.shot_attempts_for) AS shot_attempts_for,
        SUM(stats.shot_attempts_against) AS shot_attempts_against,
        ${playoffTeamRates}
      FROM moneypuck_team_game_stats AS stats
      JOIN games AS game
        ON game.id = stats.game_id
      JOIN teams AS team
        ON team.id = stats.team_id
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id
       AND team_season.season_id = game.season_id
      WHERE team.nhl_id = $1
        AND game.season_id = $2
        AND game.game_type = $3
      GROUP BY
        team.id,
        team.nhl_id,
        team.franchise_id,
        team_season.abbreviation,
        team.abbreviation,
        team_season.full_name,
        team.name,
        game.season_id,
        stats.situation
      ORDER BY ${situationOrder}
    `,
    gameType === 2 ? [nhlTeamId, seasonId] : [nhlTeamId, seasonId, gameType],
  );

  const firstRow = rows[0];
  if (!firstRow) {
    return null;
  }

  return {
    seasonId,
    team: mapTeam(firstRow),
    situations: rows.map(mapTeamSituation),
  };
}

function mapTeam(row: TeamSituationRow): TeamIdentity {
  return {
    id: row.team_id,
    nhlTeamId: row.nhl_team_id,
    franchiseId: row.franchise_id,
    abbreviation: row.abbreviation,
    name: row.team_name,
  };
}

function mapTeamSituation(row: TeamSituationRow): MoneyPuckTeamSituation {
  return {
    situation: row.situation,
    gamesPlayed: row.games_played,
    pdo: row.pdo ?? null,
    iceTimeSeconds: row.ice_time_seconds,
    hitsPer60: perSixty(row.hits, row.ice_time_seconds),
    highDangerExpectedGoalsFor: row.high_danger_x_goals_for ?? null,
    highDangerExpectedGoalsAgainst: row.high_danger_x_goals_against ?? null,
    highDangerExpectedGoalsPercentage: row.high_danger_x_goals_for != null && row.high_danger_x_goals_against != null && row.high_danger_x_goals_for + row.high_danger_x_goals_against > 0
      ? row.high_danger_x_goals_for / (row.high_danger_x_goals_for + row.high_danger_x_goals_against) : null,
    expectedGoalsPercentage: row.x_goals_percentage,
    corsiPercentage: row.corsi_percentage,
    fenwickPercentage: row.fenwick_percentage,
    expectedGoalsFor: row.x_goals_for,
    expectedGoalsAgainst: row.x_goals_against,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    shotAttemptsFor: row.shot_attempts_for,
    shotAttemptsAgainst: row.shot_attempts_against,
  };
}
