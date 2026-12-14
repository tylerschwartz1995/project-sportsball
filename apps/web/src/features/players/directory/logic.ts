import {
  type PlayerDirectoryPage
} from "@/data/players";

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

export const skaterTableColumns = [
  { key: "games", label: "GP" },
  { key: "goals", label: "G" },
  { key: "assists", label: "A" },
  { key: "points", label: "PTS" },
  { key: "plusMinus", label: "+/-" },
  { key: "shotsOnGoal", label: "S" },
  { key: "powerPlayPoints", label: "PPP" },
  { key: "penaltyMinutes", label: "PIM" },
  { key: "hits", label: "Hits" },
];

export const goalieTableColumns = [
  { key: "games", label: "GP" },
  { key: "savePercentage", label: "SV%" },
  { key: "goalsAgainstAverage", label: "GAA" },
  { key: "wins", label: "W" },
  { key: "losses", label: "L" },
  { key: "overtimeLosses", label: "OTL" },
  { key: "shutouts", label: "SO" },
];

export function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function formatSavePercentage(value: number | null): string {
  return value === null ? "—" : value.toFixed(3).replace(/^0/, "");
}

export function emptyDirectoryPage<Player>(): PlayerDirectoryPage<Player> {
  return {
    items: [],
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    firstItem: 0,
    lastItem: 0,
  };
}
