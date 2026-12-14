import type { MoneyPuckSeasonUnitStats } from "@/contracts/season-unit";
import { paginate, parsePage, parseSortDirection } from "./directory";
import { highDangerShare } from "./line-metrics";

export const lineSortKeys = [
  "iceTime", "games", "players", "goalsFor", "goalsAgainst", "xg", "corsi", "hdXg",
] as const;
type SortKey = (typeof lineSortKeys)[number];

// Send only the identity and figures that the season table actually uses.
export function teamLineRow({
  unitKey, players, gamesPlayed, iceTimeSeconds, goalsFor, goalsAgainst,
  expectedGoalsPercentage, corsiPercentage, highDangerExpectedGoalsFor,
  highDangerExpectedGoalsAgainst,
}: MoneyPuckSeasonUnitStats) {
  return {
    unitKey, players, gamesPlayed, iceTimeSeconds, goalsFor, goalsAgainst,
    expectedGoalsPercentage, corsiPercentage, highDangerExpectedGoalsFor,
    highDangerExpectedGoalsAgainst,
  };
}
export type TeamLine = ReturnType<typeof teamLineRow>;

function value(row: TeamLine, key: SortKey) {
  switch (key) {
    case "iceTime": return row.iceTimeSeconds;
    case "games": return row.gamesPlayed;
    case "players": return row.players.map(p => p.name).join(" / ");
    case "xg": return row.expectedGoalsPercentage;
    case "corsi": return row.corsiPercentage;
    case "hdXg": return highDangerShare(row);
    default: return row[key];
  }
}

export function teamLinePage(
  source: TeamLine[], minimumMinutes: number, params: Pick<URLSearchParams, "get">,
) {
  const sort = lineSortKeys.find(k => k === params.get("lineSort")) ?? "iceTime";
  const direction = parseSortDirection(params.get("lineDirection") ?? undefined,
    sort === "players" || sort === "goalsAgainst" ? "asc" : "desc");
  const rows = source.filter(row => row.iceTimeSeconds >= minimumMinutes * 60);
  rows.sort((left, right) => {
    const a = value(left, sort);
    const b = value(right, sort);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    const delta = typeof a === "number" && typeof b === "number"
      ? a - b : String(a).localeCompare(String(b), "en");
    return direction === "asc" ? delta : -delta;
  });
  return { ...paginate(rows, parsePage(params.get("linePage") ?? undefined), 50), sort, direction };
}
