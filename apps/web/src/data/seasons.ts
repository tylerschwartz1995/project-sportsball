import "server-only";

import { formatSeasonLabel, type SeasonSummary } from "@/contracts/season";
import { query } from "@/data/database";

export type SeasonRow = {
  id: number;
  start_year: number;
  end_year: number;
};

export function seasonSummary(row: SeasonRow): SeasonSummary {
  return {
    id: row.id,
    startYear: row.start_year,
    endYear: row.end_year,
    label: formatSeasonLabel(row.start_year, row.end_year),
  };
}

export async function listSeasons(): Promise<SeasonSummary[]> {
  const rows = await query<SeasonRow>(`
    SELECT season.id, season.start_year, season.end_year
    FROM seasons AS season
    WHERE EXISTS (
      SELECT 1 FROM team_season_stats AS available
      WHERE available.season_id = season.id
    )
    ORDER BY season.id DESC
  `);

  return rows.map(seasonSummary);
}
