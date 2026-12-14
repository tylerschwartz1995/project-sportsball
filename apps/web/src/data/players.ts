import "server-only";

import type {
  DirectoryPlayer,
  GoalieSeasonSummary,
  PlayerDetail,
  PlayerProfile,
  PlayerSeasonIndex,
  SkaterSeasonSummary,
} from "@/contracts/player";
import type { PageSlice } from "@/lib/directory";
import type { PlayerPositionFilter } from "@/lib/player-position";
import type { TeamIdentity } from "@/contracts/team";
import { query } from "@/data/database";
import { playerCareerSelect, type CareerSeason } from "./player-career";

type PlayerProfileRow = {
  id: number;
  nhl_player_id: number;
  player_name: string;
  position: string | null;
  birth_date: string | null;
  birth_city: string | null;
  birth_state_province: string | null;
  birth_country: string | null;
  height_in_inches: number | null;
  weight_in_pounds: number | null;
  shoots_catches: string | null;
  is_active: boolean | null;
  sweater_number: number | null;
  draft_year: number | null;
  draft_team_abbrev: string | null;
  draft_round: number | null;
  draft_overall_pick: number | null;
};

type SkaterRow = {
  nhl_player_id: number;
  player_name: string;
  position: string | null;
  birth_city: string | null;
  birth_state_province: string | null;
  birth_country: string | null;
  season_id: number;
  game_type: number;
  games_played: number;
  teams_played_for: number;
  teams: TeamIdentity[];
  goals: number;
  assists: number;
  points: number;
  plus_minus: number;
  penalty_minutes: number;
  power_play_goals: number;
  power_play_points: number | null;
  shots_on_goal: number;
  hits: number;
  blocked_shots: number;
  time_on_ice_seconds: number | null;
};

type GoalieRow = {
  nhl_player_id: number;
  player_name: string;
  position: string | null;
  birth_city: string | null;
  birth_state_province: string | null;
  birth_country: string | null;
  season_id: number;
  game_type: number;
  games_played: number;
  teams_played_for: number;
  teams: TeamIdentity[];
  games_started: number;
  wins: number;
  losses: number;
  overtime_losses: number;
  goals_against: number;
  shots_against: number;
  saves: number;
  save_percentage: number | null;
  shutouts: number | null;
  time_on_ice_seconds: number;
};

type PlayerCountRow = {
  total: string;
};

type PlayerDirectoryOptions = {
  seasonId: number;
  gameType?: number;
  query: string;
  sort: string;
  direction: "asc" | "desc";
  requestedPage: number;
  pageSize?: number;
  minGames: number;
  country: string;
  region: string;
  city: string;
};

export type SkaterDirectoryOptions = PlayerDirectoryOptions & {
  position: PlayerPositionFilter;
  minGoals: number;
  minAssists: number;
  minPoints: number;
};

export type GoalieDirectoryOptions = PlayerDirectoryOptions & {
  minWins: number;
  minSavePercentage: number;
};

export type PlayerDirectoryPage<Player> = PageSlice<Player>;

function playerTeams(kind: "skater" | "goalie") {
  return `COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', team.id,
          'nhlTeamId', team.nhl_id,
          'franchiseId', team.franchise_id,
          'abbreviation', COALESCE(team_season.abbreviation, team.abbreviation),
          'name', COALESCE(team_season.full_name, team.name)
        )
        ORDER BY split.games_played DESC, team.name
      )
      FROM official_${kind}_season_stats AS split
      JOIN teams AS team ON team.id = split.team_id
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id
       AND team_season.season_id = split.season_id
      WHERE split.player_id = stats.player_id
        AND split.season_id = stats.season_id
        AND split.game_type = stats.game_type
    ), '[]'::jsonb) AS teams`;
}

const skaterColumns = `
    player.nhl_id::integer AS nhl_player_id,
    player.display_name AS player_name,
    player.position,
    player.birth_city,
    player.birth_state_province,
    player.birth_country,
    stats.season_id,
    stats.game_type,
    stats.games_played,
    stats.teams_played_for,
    ${playerTeams("skater")},
    stats.goals,
    stats.assists,
    stats.points,
    stats.plus_minus,
    stats.penalty_minutes,
    stats.power_play_goals,
    (SELECT CASE WHEN COUNT(*) = COUNT(split.power_play_points)
      THEN SUM(split.power_play_points)::integer ELSE NULL END
      FROM official_skater_season_stats AS split
      WHERE split.player_id = stats.player_id
        AND split.season_id = stats.season_id
        AND split.game_type = stats.game_type) AS power_play_points,
    stats.shots_on_goal,
    stats.hits,
    stats.blocked_shots,
    stats.time_on_ice_seconds
  FROM skater_season_stats AS stats
  JOIN players AS player
    ON player.id = stats.player_id
`;

const skaterSelect = `SELECT ${skaterColumns}`;

const goalieColumns = `
    player.nhl_id::integer AS nhl_player_id,
    player.display_name AS player_name,
    player.position,
    player.birth_city,
    player.birth_state_province,
    player.birth_country,
    stats.season_id,
    stats.game_type,
    stats.games_played,
    stats.teams_played_for,
    ${playerTeams("goalie")},
    stats.games_started,
    stats.wins,
    stats.losses,
    stats.overtime_losses,
    stats.goals_against,
    stats.shots_against,
    stats.saves,
    stats.save_percentage,
    (SELECT CASE WHEN count(*) > 0 AND count(*) = count(split.shutouts)
       THEN sum(split.shutouts)::integer ELSE NULL END
     FROM official_goalie_season_stats AS split
     WHERE split.player_id = stats.player_id
       AND split.season_id = stats.season_id
       AND split.game_type = stats.game_type) AS shutouts,
    stats.time_on_ice_seconds
  FROM goalie_season_stats AS stats
  JOIN players AS player
    ON player.id = stats.player_id
`;

const goalieSelect = `SELECT ${goalieColumns}`;

// Fixed SQL identifiers only. Each list uses the full directory's tie breakers.
const leaderMetrics = [
  ["points", "Points", "points"],
  ["goals", "Goals", "goals"],
  ["assists", "Assists", "assists"],
  ["shotsOnGoal", "Shots on goal", "shots_on_goal"],
  ["hits", "Hits", "hits"],
  ["wins", "Goalie wins", "wins"],
] as const;

type LeaderRow = {
  metric: string;
  nhl_player_id: number;
  player_name: string;
  teams: TeamIdentity[];
  total: number;
  place: number;
};

export async function listPlayerLeaders(seasonId: number, gameType: number) {
  const lists = leaderMetrics.map(([key, , column]) => {
    const goalie = key === "wins";
    const order = goalie ? goalieDirectoryOrder : skaterDirectoryOrder;
    const kind = goalie ? "goalie" : "skater";
    return `SELECT '${key}' AS metric, nhl_player_id, player_name, ${playerTeams(kind)},
                   ${column} AS total, rank() OVER (ORDER BY ${column} DESC)::int AS place,
                   row_num
            FROM (
              SELECT row_number() OVER (ORDER BY ${order(key, "desc")}) AS row_num,
                     player.nhl_id::integer AS nhl_player_id, player.display_name AS player_name,
                     stats.player_id, stats.season_id, stats.game_type, stats.${column}
              FROM ${kind}_season_stats AS stats
              JOIN players AS player ON player.id = stats.player_id
              WHERE stats.season_id = $1 AND stats.game_type = $2
                AND stats.${column} IS NOT NULL
              ORDER BY ${order(key, "desc")}
              LIMIT 5
            ) AS stats`;
  });
  const rows = await query<LeaderRow>(lists.join(" UNION ALL ") + " ORDER BY metric, row_num", [seasonId, gameType]);
  return leaderMetrics.map(([key, label]) => ({
    key, label,
    players: rows.filter(row => row.metric === key),
  }));
}

export async function listPlayersBySeason(
  seasonId: number,
  gameType = 2,
): Promise<PlayerSeasonIndex> {
  const [skaterRows, goalieRows] = await Promise.all([
    query<SkaterRow>(
      `
        ${skaterSelect}
        WHERE stats.season_id = $1
          AND stats.game_type = $2
        ORDER BY stats.points DESC, stats.goals DESC, player.display_name
      `,
      [seasonId, gameType],
    ),
    query<GoalieRow>(
      `
        ${goalieSelect}
        WHERE stats.season_id = $1
          AND stats.game_type = $2
        ORDER BY stats.games_played DESC, stats.wins DESC, player.display_name
      `,
      [seasonId, gameType],
    ),
  ]);

  return {
    seasonId,
    skaters: skaterRows.map(mapSkater),
    goalies: goalieRows.map(mapGoalie),
  };
}

function addPositionCondition(conditions: string[], values: unknown[], position: PlayerPositionFilter) {
  if (position) {
    values.push(
      position === "F" ? ["C", "L", "R"] : [position],
    );
    conditions.push(`UPPER(COALESCE(player.position, '')) = ANY($${values.length}::text[])`);
  }
}

/**
 * One season, phase and player type. Aggregate the team splits once for the
 * whole table, keeping partial official totals unknown. The database supplies
 * the name order so locale differences cannot change ties on the client.
 */
export async function listDirectoryPlayers(options: {
  seasonId: number;
  gameType: number;
  category: "skaters" | "goalies";
  position: PlayerPositionFilter;
  query: string;
}): Promise<DirectoryPlayer[]> {
  const values: unknown[] = [options.seasonId, options.gameType];
  const conditions = buildCommonDirectoryConditions(
    { query: options.query, country: "", region: "", city: "" }, values,
  );
  const kind = options.category === "goalies" ? "goalie" : "skater";
  if (kind === "skater") addPositionCondition(conditions, values, options.position);
  const splitStat = kind === "skater" ? "power_play_points" : "shutouts";
  const metrics = kind === "skater" ? `
      stats.goals, stats.assists, stats.points, stats.plus_minus AS "plusMinus",
      stats.penalty_minutes AS "penaltyMinutes", stats.shots_on_goal AS "shotsOnGoal",
      stats.hits, splits.total AS "powerPlayPoints"` : `
      stats.wins, stats.losses, stats.overtime_losses AS "overtimeLosses",
      stats.goals_against AS "goalsAgainst", stats.saves, stats.save_percentage AS "savePercentage",
      stats.time_on_ice_seconds AS "timeOnIceSeconds", splits.total AS shutouts`;

  return query<DirectoryPlayer>(`
    SELECT '${kind}' AS kind, player.nhl_id::integer AS "nhlPlayerId",
      player.display_name AS name, player.position, stats.games_played AS "gamesPlayed",
      COALESCE(splits.teams, '[]'::jsonb) AS teams, ${metrics}
    FROM ${kind}_season_stats AS stats
    JOIN players AS player ON player.id = stats.player_id
    LEFT JOIN (
      SELECT split.player_id,
        jsonb_agg(jsonb_build_object(
          'nhlTeamId', team.nhl_id,
          'abbreviation', COALESCE(team_season.abbreviation, team.abbreviation),
          'name', COALESCE(team_season.full_name, team.name)
        ) ORDER BY split.games_played DESC, team.name) AS teams,
        CASE WHEN count(*) = count(split.${splitStat})
          THEN sum(split.${splitStat})::integer END AS total
      FROM official_${kind}_season_stats AS split
      JOIN teams AS team ON team.id = split.team_id
      LEFT JOIN team_seasons AS team_season
        ON team_season.team_id = team.id AND team_season.season_id = split.season_id
      WHERE split.season_id = $1 AND split.game_type = $2
      GROUP BY split.player_id
    ) AS splits ON splits.player_id = stats.player_id
    WHERE ${conditions.join(" AND ")}
    ORDER BY player.display_name, player.nhl_id
  `, values);
}

export async function listSkaterDirectoryPage(
  options: SkaterDirectoryOptions,
): Promise<PlayerDirectoryPage<SkaterSeasonSummary>> {
  const gameType = options.gameType ?? 2;
  const pageSize = boundedPageSize(options.pageSize);
  const values: unknown[] = [options.seasonId, gameType];
  const conditions = buildCommonDirectoryConditions(options, values);

  addPositionCondition(conditions, values, options.position);
  addMinimumCondition(conditions, values, "stats.games_played", options.minGames);
  addMinimumCondition(conditions, values, "stats.goals", options.minGoals);
  addMinimumCondition(conditions, values, "stats.assists", options.minAssists);
  addMinimumCondition(conditions, values, "stats.points", options.minPoints);

  return listDirectoryPage({
    table: "skater_season_stats",
    select: skaterSelect,
    conditions,
    values,
    orderBy: skaterDirectoryOrder(options.sort, options.direction),
    requestedPage: options.requestedPage,
    pageSize,
    mapRow: mapSkater,
  });
}

export async function listGoalieDirectoryPage(
  options: GoalieDirectoryOptions,
): Promise<PlayerDirectoryPage<GoalieSeasonSummary>> {
  const gameType = options.gameType ?? 2;
  const pageSize = boundedPageSize(options.pageSize);
  const values: unknown[] = [options.seasonId, gameType];
  const conditions = buildCommonDirectoryConditions(options, values);

  addMinimumCondition(conditions, values, "stats.games_played", options.minGames);
  addMinimumCondition(conditions, values, "stats.wins", options.minWins);
  addMinimumCondition(
    conditions,
    values,
    "COALESCE(stats.save_percentage, 0)",
    options.minSavePercentage,
  );

  return listDirectoryPage({
    table: "goalie_season_stats",
    select: goalieSelect,
    conditions,
    values,
    orderBy: goalieDirectoryOrder(options.sort, options.direction),
    requestedPage: options.requestedPage,
    pageSize,
    mapRow: mapGoalie,
  });
}

type DirectoryConfig<Row extends Record<string, unknown>, Player> = {
  table: "skater_season_stats" | "goalie_season_stats";
  select: string;
  conditions: string[];
  values: unknown[];
  orderBy: string;
  requestedPage: number;
  pageSize: number;
  mapRow: (row: Row) => Player;
};

async function listDirectoryPage<Row extends Record<string, unknown>, Player>({
  table,
  select,
  conditions,
  values,
  orderBy,
  requestedPage,
  pageSize,
  mapRow,
}: DirectoryConfig<Row, Player>): Promise<PlayerDirectoryPage<Player>> {
  const where = conditions.join("\n          AND ");
  // Count and clamp in one round trip, including stale links to a page
  // beyond the end of the filtered results. Only project the requested rows.
  const limit = `$${values.length + 1}`;
  const page = `$${values.length + 2}`;
  const rows = await query<Row & PlayerCountRow>(
    `
      SELECT result.*, totals.total::text AS total
      FROM (
        SELECT COUNT(*) AS total
        FROM ${table} AS stats
        JOIN players AS player ON player.id = stats.player_id
        WHERE ${where}
      ) AS totals
      CROSS JOIN LATERAL (
        ${select}
        WHERE ${where}
        ORDER BY ${orderBy}
        LIMIT ${limit}
        OFFSET LEAST(${page}::bigint, GREATEST(totals.total - 1, 0) / ${limit}) * ${limit}
      ) AS result
    `,
    [...values, pageSize, optionsPage(requestedPage) - 1],
  );
  const totalItems = Number(rows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(optionsPage(requestedPage), totalPages);
  const offset = (currentPage - 1) * pageSize;
  return {
    items: rows.map(mapRow),
    currentPage,
    totalPages,
    totalItems,
    firstItem: rows.length === 0 ? 0 : offset + 1,
    lastItem: offset + rows.length,
  };
}

function buildCommonDirectoryConditions(
  options: Pick<PlayerDirectoryOptions, "query" | "country" | "region" | "city">,
  values: unknown[],
): string[] {
  const conditions = ["stats.season_id = $1", "stats.game_type = $2"];
  if (options.query) {
    values.push(options.query.toLocaleLowerCase());
    conditions.push(`strpos(
      lower(concat_ws(' ',
        player.display_name,
        player.position,
        CASE UPPER(COALESCE(player.position, ''))
          WHEN 'C' THEN 'Center'
          WHEN 'D' THEN 'Defenseman'
          WHEN 'G' THEN 'Goalie'
          WHEN 'L' THEN 'LW Left Wing'
          WHEN 'R' THEN 'RW Right Wing'
          ELSE ''
        END
      )),
      $${values.length}
    ) > 0`);
  }
  addTextCondition(conditions, values, "player.birth_country", options.country);
  addTextCondition(conditions, values, "player.birth_state_province", options.region);
  addTextCondition(conditions, values, "player.birth_city", options.city);
  return conditions;
}

function addTextCondition(
  conditions: string[],
  values: unknown[],
  column: string,
  value: string,
) {
  if (!value) return;
  values.push(value);
  conditions.push(`${column} = $${values.length}`);
}

function addMinimumCondition(
  conditions: string[],
  values: unknown[],
  column: string,
  value: number,
) {
  if (value <= 0) return;
  values.push(value);
  conditions.push(`${column} >= $${values.length}`);
}

function boundedPageSize(value: number | undefined): number {
  return Math.max(1, Math.min(Math.trunc(value ?? 50), 100));
}

function optionsPage(value: number): number {
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
}

function sortDirection(value: "asc" | "desc"): "ASC" | "DESC" {
  return value === "asc" ? "ASC" : "DESC";
}

function skaterDirectoryOrder(sort: string, direction: "asc" | "desc"): string {
  const order = sortDirection(direction);
  const columns: Record<string, string[]> = {
    goals: ["stats.goals", "stats.points"],
    assists: ["stats.assists", "stats.points"],
    games: ["stats.games_played", "stats.points"],
    plusMinus: ["stats.plus_minus", "stats.points"],
    penaltyMinutes: ["stats.penalty_minutes", "stats.points"],
    shotsOnGoal: ["stats.shots_on_goal", "stats.points"],
    hits: ["stats.hits", "stats.points"],
    powerPlayPoints: ["power_play_points", "stats.points"],
    teamsPlayedFor: ["stats.teams_played_for", "stats.points"],
    name: ["player.display_name"],
    points: ["stats.points", "stats.goals"],
  };
  const selected = columns[sort] ?? columns.points;
  const clauses = selected.map((column) => `${column} ${order} NULLS LAST`);
  clauses.push(
    `player.display_name ${sort === "points" ? (order === "ASC" ? "DESC" : "ASC") : "ASC"}`,
  );
  clauses.push("player.nhl_id ASC");
  return clauses.join(", ");
}

function goalieDirectoryOrder(sort: string, direction: "asc" | "desc"): string {
  const order = sortDirection(direction);
  const columns: Record<string, string[]> = {
    wins: ["stats.wins", "stats.games_played"],
    games: ["stats.games_played", "stats.wins"],
    gamesStarted: ["stats.games_started", "stats.games_played"],
    losses: ["stats.losses", "stats.games_played"],
    overtimeLosses: ["stats.overtime_losses", "stats.games_played"],
    goalsAgainst: ["stats.goals_against", "stats.games_played"],
    saves: ["stats.saves", "stats.games_played"],
    goalsAgainstAverage: ["(stats.goals_against * 3600.0 / NULLIF(stats.time_on_ice_seconds, 0))"],
    shutouts: ["shutouts"],
    name: ["player.display_name"],
  };
  if (sort === "savePercentage" || !(sort in columns)) {
    return `stats.save_percentage ${order} NULLS LAST, stats.games_played ${order}, player.display_name ${order === "ASC" ? "DESC" : "ASC"}, player.nhl_id ASC`;
  }
  const clauses = columns[sort].map((column) => `${column} ${order} NULLS LAST`);
  clauses.push("player.display_name ASC", "player.nhl_id ASC");
  return clauses.join(", ");
}

/** Keep the public detail contract independent of the all-time career table. */
export async function getPlayerDetail(nhlPlayerId: number): Promise<PlayerDetail | null> {
  return (await readPlayer(nhlPlayerId, false))?.detail ?? null;
}

export function getPlayerProfile(nhlPlayerId: number) {
  return readPlayer(nhlPlayerId, true);
}

// Return a single player's short, ordered histories in the same database
// snapshot. Leave the second pooled connection available for advanced stats.
async function readPlayer(nhlPlayerId: number, includeCareer: boolean) {
  const [row] = await query<PlayerProfileRow & {
    skaters: SkaterRow[] | null;
    goalies: GoalieRow[] | null;
    career?: CareerSeason[] | null;
  }>(
    `
        SELECT
          player.id::integer AS id,
          player.nhl_id::integer AS nhl_player_id,
          player.display_name AS player_name,
          player.position,
          player.birth_date::text AS birth_date,
          player.birth_city,
          player.birth_state_province,
          player.birth_country,
          player.height_in_inches,
          player.weight_in_pounds,
          player.shoots_catches,
          player.is_active,
          player.sweater_number,
          player.draft_year,
          player.draft_team_abbrev,
          player.draft_round,
          player.draft_overall_pick,
          (SELECT json_agg(skater) FROM (
            ${skaterSelect}
            WHERE player.nhl_id = $1
            ORDER BY stats.season_id DESC, stats.game_type
          ) AS skater) AS skaters,
          (SELECT json_agg(goalie) FROM (
            ${goalieSelect}
            WHERE player.nhl_id = $1
            ORDER BY stats.season_id DESC, stats.game_type
          ) AS goalie) AS goalies
          ${includeCareer ? `, (SELECT json_agg(season) FROM (${playerCareerSelect}) AS season) AS career` : ""}
        FROM players AS player
        WHERE player.nhl_id = $1
    `,
    [nhlPlayerId],
  );
  if (!row) return null;
  return {
    detail: {
      profile: mapProfile(row),
      skaterSeasons: (row.skaters ?? []).map(mapSkater),
      goalieSeasons: (row.goalies ?? []).map(mapGoalie),
    },
    career: row.career ?? [],
  };
}

function mapProfile(row: PlayerProfileRow): PlayerProfile {
  const birthPlace = [
    row.birth_city,
    row.birth_state_province,
    row.birth_country,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    id: row.id,
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    position: row.position,
    birthDate: row.birth_date,
    birthPlace: birthPlace || null,
    heightInInches: row.height_in_inches,
    weightInPounds: row.weight_in_pounds,
    shootsCatches: row.shoots_catches,
    isActive: row.is_active,
    sweaterNumber: row.sweater_number,
    draftYear: row.draft_year,
    draftTeamAbbreviation: row.draft_team_abbrev,
    draftRound: row.draft_round,
    draftOverallPick: row.draft_overall_pick,
  };
}

function mapSkater(row: SkaterRow): SkaterSeasonSummary {
  return {
    kind: "skater",
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    position: row.position,
    birthCity: row.birth_city,
    birthStateProvince: row.birth_state_province,
    birthCountry: row.birth_country,
    seasonId: row.season_id,
    gameType: row.game_type,
    gamesPlayed: row.games_played,
    teamsPlayedFor: row.teams_played_for,
    teams: row.teams ?? [],
    goals: row.goals,
    assists: row.assists,
    points: row.points,
    plusMinus: row.plus_minus,
    penaltyMinutes: row.penalty_minutes,
    powerPlayGoals: row.power_play_goals,
    powerPlayPoints: row.power_play_points ?? null,
    shotsOnGoal: row.shots_on_goal,
    hits: row.hits,
    blockedShots: row.blocked_shots,
    timeOnIceSeconds: row.time_on_ice_seconds,
  };
}

function mapGoalie(row: GoalieRow): GoalieSeasonSummary {
  return {
    kind: "goalie",
    nhlPlayerId: row.nhl_player_id,
    name: row.player_name,
    position: row.position,
    birthCity: row.birth_city,
    birthStateProvince: row.birth_state_province,
    birthCountry: row.birth_country,
    seasonId: row.season_id,
    gameType: row.game_type,
    gamesPlayed: row.games_played,
    teamsPlayedFor: row.teams_played_for,
    teams: row.teams ?? [],
    gamesStarted: row.games_started,
    wins: row.wins,
    losses: row.losses,
    overtimeLosses: row.overtime_losses,
    goalsAgainst: row.goals_against,
    shotsAgainst: row.shots_against,
    saves: row.saves,
    savePercentage: row.save_percentage,
    shutouts: row.shutouts ?? null,
    timeOnIceSeconds: row.time_on_ice_seconds,
  };
}
