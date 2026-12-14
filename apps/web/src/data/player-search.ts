import "server-only";
import { query } from "@/data/database";

// Use the same Unicode decomposition for names and input without a database extension.
function folded(expression: string) {
  // UTF-8 ASCII names have equal byte and character lengths. They need
  // case folding only, which avoids normalization and a regex for most rows.
  return `CASE WHEN octet_length(${expression}) = length(${expression})
    THEN lower(${expression})
    ELSE translate(lower(regexp_replace(normalize(${expression}, NFD), '[\u0300-\u036f]', '', 'g')), 'øłđ', 'old') END`;
}

type SearchResults = {
  players: { id: number; name: string; position: string | null }[];
  teams: { id: number; name: string; abbreviation: string; season: number }[];
};

// A keystroke should occupy at most one pooled connection. Normalize the
// term once and aggregate only the ordered matches, never the full directory.
export async function searchDirectory(name: string, seasonId: number | null = null): Promise<SearchResults> {
  const term = name.trim().slice(0, 100);
  if (term.length < 2) return { players: [], teams: [] };
  const [matches] = await query<SearchResults>(
    `
      WITH input AS (
        SELECT ${folded("$1::text")} AS term
      ), names AS (
        SELECT nhl_id::integer AS id, display_name AS name, position,
               ${folded("display_name")} AS normalized
        FROM players WHERE nhl_id IS NOT NULL
      ), player_matches AS (
        SELECT id, name, position
        FROM names CROSS JOIN input
        WHERE length(term) >= 2 AND strpos(normalized, term) > 0
        ORDER BY (normalized = term) DESC, starts_with(normalized, term) DESC,
                 (strpos(normalized, ' ' || term) > 0) DESC, name, id
        LIMIT 50
      ), identities AS (
        SELECT team.nhl_id::integer AS id, stats.season_id AS season,
               coalesce(ts.full_name, team.name) AS name,
               coalesce(ts.abbreviation, team.abbreviation) AS abbreviation
        FROM team_season_stats stats
        JOIN teams team ON team.id = stats.team_id
        LEFT JOIN team_seasons ts ON ts.team_id = stats.team_id AND ts.season_id = stats.season_id
        WHERE stats.game_type = 2 AND team.nhl_id IS NOT NULL
      ), team_matches AS (
        SELECT DISTINCT ON (id) id, name, abbreviation, season,
               lower(abbreviation) = term AS exact_code
        FROM identities CROSS JOIN input
        WHERE length(term) >= 2 AND (strpos(${folded("name")}, term) > 0
                                    OR starts_with(lower(abbreviation), term))
        ORDER BY id, exact_code DESC, (season = $2) DESC, season DESC
      ), clubs AS (
        SELECT id, name, abbreviation, season FROM team_matches
        ORDER BY exact_code DESC, (season = $2) DESC, season DESC, name, id
      )
      SELECT COALESCE((SELECT json_agg(player_matches) FROM player_matches), '[]') AS players,
             COALESCE((SELECT json_agg(clubs) FROM clubs), '[]') AS teams
    `,
    [term, seasonId],
  );
  return matches;
}
