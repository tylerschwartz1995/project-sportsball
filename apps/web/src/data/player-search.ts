import "server-only";
import { query } from "@/data/database";

// Use the same Unicode decomposition for names and input without a database extension.
function folded(expression: string) {
  return `translate(lower(regexp_replace(normalize(${expression}, NFD), '[\u0300-\u036f]', '', 'g')), 'øłđ', 'old')`;
}

export async function findPlayers(name: string) {
  const term = name.trim().slice(0, 100);
  if (term.length < 2) return [];
  return query<{ id: number; name: string; position: string | null }>(
    `
    WITH matches AS (
      SELECT nhl_id::integer AS id, display_name AS name, position,
             ${folded("display_name")} AS normalized
      FROM players WHERE nhl_id IS NOT NULL
    )
    SELECT id, name, position
    FROM matches, (SELECT ${folded("$1::text")} AS term) AS input
    WHERE length(term) >= 2 AND strpos(normalized, term) > 0
    ORDER BY (normalized = term) DESC, starts_with(normalized, term) DESC,
             (strpos(normalized, ' ' || term) > 0) DESC, name, id
    LIMIT 50
    `,
    [term],
  );
}

export async function findTeams(name: string, seasonId: number | null) {
  const term = name.trim().slice(0, 100);
  if (term.length < 2) return [];
  return query<{ id: number; name: string; abbreviation: string; season: number }>(
    `
    WITH identities AS (
      SELECT team.nhl_id::integer AS id, stats.season_id AS season,
             coalesce(ts.full_name, team.name) AS name,
             coalesce(ts.abbreviation, team.abbreviation) AS abbreviation
      FROM team_season_stats stats
      JOIN teams team ON team.id = stats.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = stats.team_id AND ts.season_id = stats.season_id
      WHERE stats.game_type = 2 AND team.nhl_id IS NOT NULL
    ), matches AS (
      SELECT DISTINCT ON (id) id, name, abbreviation, season,
             lower(abbreviation) = term AS exact_code
      FROM identities, (SELECT ${folded("$1::text")} AS term) AS input
      WHERE length(term) >= 2 AND (strpos(${folded("name")}, term) > 0
                                  OR starts_with(lower(abbreviation), term))
      ORDER BY id, exact_code DESC, (season = $2) DESC, season DESC
    )
    SELECT id, name, abbreviation, season FROM matches
    ORDER BY exact_code DESC, (season = $2) DESC, season DESC, name, id
    `,
    [term, seasonId],
  );
}
