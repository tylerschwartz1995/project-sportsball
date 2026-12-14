import type { DirectoryGoalie, DirectoryPlayer, DirectorySkater } from "@/contracts/player";
import { compareNullable } from "@/lib/directory";
import { goalieSortOptions, skaterSortOptions } from "@/lib/player-sort-options";

export type PlayersPageProps = {
  searchParams: Promise<{
    view?: string | string[];
    season?: string | string[];
    q?: string | string[];
    type?: string | string[];
    sort?: string | string[];
    dir?: string | string[];
    page?: string | string[];
    phase?: string | string[];
    position?: string | string[];
  }>;
};

type DirectorySort = (typeof skaterSortOptions | typeof goalieSortOptions)[number]["value"];

type Column<Player> = {
  key: DirectorySort;
  label: string;
  value: (player: Player) => number | string | null | undefined;
};

export const skaterTableColumns: Column<DirectorySkater>[] = [
  { key: "games", label: "GP", value: p => p.gamesPlayed },
  { key: "goals", label: "G", value: p => p.goals },
  { key: "assists", label: "A", value: p => p.assists },
  { key: "points", label: "PTS", value: p => p.points },
  { key: "plusMinus", label: "+/-", value: p => p.plusMinus > 0 ? `+${p.plusMinus}` : p.plusMinus },
  { key: "shotsOnGoal", label: "S", value: p => p.shotsOnGoal },
  { key: "powerPlayPoints", label: "PPP", value: p => p.powerPlayPoints },
  { key: "penaltyMinutes", label: "PIM", value: p => p.penaltyMinutes },
  { key: "hits", label: "Hits", value: p => p.hits },
];

function goalsAgainstAverage(player: DirectoryGoalie) {
  return player.timeOnIceSeconds > 0 ? player.goalsAgainst * 3600 / player.timeOnIceSeconds : null;
}

export const goalieTableColumns: Column<DirectoryGoalie>[] = [
  { key: "games", label: "GP", value: p => p.gamesPlayed },
  { key: "savePercentage", label: "SV%", value: p => p.savePercentage?.toFixed(3).replace(/^0/, "") },
  { key: "goalsAgainstAverage", label: "GAA", value: p => goalsAgainstAverage(p)?.toFixed(2) },
  { key: "wins", label: "W", value: p => p.wins },
  { key: "losses", label: "L", value: p => p.losses },
  { key: "overtimeLosses", label: "OTL", value: p => p.overtimeLosses },
  { key: "shutouts", label: "SO", value: p => p.shutouts },
];

export function directorySort(category: "skaters" | "goalies", requested: string | null): DirectorySort {
  const options = category === "goalies" ? goalieSortOptions : skaterSortOptions;
  return options.find(option => option.value === requested)?.value ?? options[0].value;
}

// Match the database ordering before pagination, including the secondary
// metric and the unrounded GAA. Missing provider values always come last.
function metrics(player: DirectoryPlayer, sort: DirectorySort): [number | null, number | null] {
  if (sort === "name") return [null, null];
  if (player.kind === "skater") {
    if (sort === "games") return [player.gamesPlayed, player.points];
    switch (sort) {
      case "goals": case "assists": case "plusMinus": case "penaltyMinutes":
      case "shotsOnGoal": case "powerPlayPoints": case "hits":
        return [player[sort] ?? null, player.points];
      default: return [player.points, player.goals];
    }
  }
  if (sort === "games") return [player.gamesPlayed, player.wins];
  if (sort === "goalsAgainstAverage") {
    return [goalsAgainstAverage(player), null];
  }
  if (sort === "shutouts") return [player.shutouts ?? null, null];
  switch (sort) {
    case "wins": case "losses": case "overtimeLosses": case "goalsAgainst": case "saves":
      return [player[sort], player.gamesPlayed];
    default: return [player.savePercentage, player.gamesPlayed];
  }
}

export function sortDirectoryPlayers(
  players: DirectoryPlayer[],
  sort: DirectorySort,
  direction: "asc" | "desc",
): DirectoryPlayer[] {
  const reverseNames = sort === "name"
    ? direction === "desc"
    : (sort === "points" || sort === "savePercentage") && direction === "asc";
  return players.map((player, index) => {
    const [primary, secondary] = metrics(player, sort);
    return { player, index, primary, secondary };
  }).sort((a, b) => {
    const result = compareNullable(a.primary, b.primary, direction)
      || compareNullable(a.secondary, b.secondary, direction);
    if (result) return result;
    // Input order is PostgreSQL's collation, including accents. Exact names
    // still resolve by ascending player ID even when the names are reversed.
    if (a.player.name === b.player.name) return a.player.nhlPlayerId - b.player.nhlPlayerId;
    return reverseNames ? b.index - a.index : a.index - b.index;
  }).map(row => row.player);
}
