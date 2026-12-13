import type { StandingsEntry } from "@/contracts/standings";
import { applySortDirection } from "@/lib/directory";

export type StandingsView = "overall" | "conference" | "division" | "wildcard";

export type StandingsPageProps = {
  searchParams: Promise<{
    season?: string | string[];
    sort?: string | string[];
    direction?: string | string[];
    dir?: string | string[];
    view?: string | string[];
    group?: string | string[];
  }>;
};

export const standingsColumns: Array<{
  key: string;
  label: string;
  description?: string;
  align?: "left" | "center" | "right";
  defaultDirection?: "asc" | "desc";
}> = [
  { key: "rank", label: "#", align: "center", defaultDirection: "asc" },
  { key: "team", label: "Team", align: "left", defaultDirection: "asc" },
  { key: "points", label: "PTS" },
  { key: "games", label: "GP" },
  { key: "wins", label: "W" },
  { key: "losses", label: "L" },
  { key: "overtimeLosses", label: "OTL" },
  { key: "pointPercentage", label: "PTS%" },
  { key: "regulationWins", label: "RW" },
  {
    key: "lastTen",
    label: "L10",
    description:
      "W–L–OTL over the last ten games or fewer so far. Sorted by points percentage.",
  },
  {
    key: "streak",
    label: "Streak",
    description:
      "Consecutive wins, overtime or shootout losses, or regulation losses. Sorted by length.",
  },
  {
    key: "home",
    label: "Home",
    description: "Home W–L–OTL, sorted by points percentage.",
  },
  {
    key: "away",
    label: "Away",
    description: "Away W–L–OTL, sorted by points percentage.",
  },
];

export function parseView(value: string | undefined): StandingsView {
  return value === "wildcard" || value === "conference" || value === "division"
    ? value
    : "overall";
}

export function buildGroups(
  standings: StandingsEntry[],
  view: StandingsView,
): Array<{ label: string; standings: StandingsEntry[] }> {
  if (view === "overall") {
    return [{ label: "League Standings", standings }];
  }
  const scope = view === "wildcard" ? "conference" : view;
  const key = scope === "conference" ? "conferenceName" : "divisionName";
  const grouped = new Map<string, StandingsEntry[]>();
  for (const team of standings) {
    const label = team[key];
    if (!label) return [];
    grouped.set(label, [...(grouped.get(label) ?? []), team]);
  }
  if (view === "wildcard") {
    // Zero alone is ambiguous. Older snapshots use it for the entire league.
    if (grouped.size !== 2) return [];
    for (const entries of grouped.values()) {
      const seeded = entries.filter((team) => team.wildcardRank === 0);
      const divisions = new Set(entries.map((team) => team.divisionName));
      if (divisions.size !== 2 || divisions.has(null)) return [];
      for (const division of divisions) {
        const ranks = seeded
          .filter((team) => team.divisionName === division)
          .map((team) => team.divisionRank);
        if (ranks.sort().join() !== "1,2,3") return [];
      }
      const race = entries
        .filter((team) => team.wildcardRank !== 0)
        .sort((a, b) => (a.wildcardRank ?? 0) - (b.wildcardRank ?? 0));
      if (
        race.length < 2 ||
        race.some(
          (team, index) =>
            team.wildcardRank !== index + 1 || (team.divisionRank ?? 0) <= 3,
        )
      )
        return [];
    }
  }
  return [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([label, entries]) => ({
      label: `${label} ${capitalize(scope)}`,
      standings: entries,
    }));
}

// Split before sorting so a user-selected metric cannot change the playoff field.
export function standingsSections(
  teams: StandingsEntry[],
  view: StandingsView,
  sort: string,
  direction: "asc" | "desc",
) {
  if (view !== "wildcard") {
    return [{ label: "", standings: sortStandings(teams, sort, direction, view) }];
  }
  const divisions = buildGroups(teams.filter(team => team.wildcardRank === 0), "division");
  const race = sortStandings(teams.filter(team => team.wildcardRank !== 0), sort, direction, view);
  return [
    ...divisions.map(({ label, standings }) => ({
      label,
      standings: sortStandings(standings, sort, direction, "division"),
    })),
    { label: "Wild Card", standings: race },
  ];
}

export function rankForView(
  team: StandingsEntry,
  view: StandingsView,
): number | null {
  if (view === "wildcard") return team.wildcardRank === 0 ? team.divisionRank : team.wildcardRank;
  if (view === "conference") return team.conferenceRank;
  if (view === "division") return team.divisionRank;
  return team.leagueRank;
}

export function sortStandings(
  standings: StandingsEntry[],
  sort: string,
  direction: "asc" | "desc",
  view: StandingsView,
): StandingsEntry[] {
  return [...standings].sort((left, right) => {
    let comparison: number;
    switch (sort) {
      case "team":
        comparison = right.teamName.localeCompare(left.teamName);
        break;
      case "games":
        comparison = right.gamesPlayed - left.gamesPlayed;
        break;
      case "wins":
        comparison = right.wins - left.wins;
        break;
      case "losses":
        comparison = right.losses - left.losses;
        break;
      case "overtimeLosses":
        comparison = right.overtimeLosses - left.overtimeLosses;
        break;
      case "regulationWins":
        comparison = right.regulationWins - left.regulationWins;
        break;
      case "goalsFor":
        comparison = right.goalsFor - left.goalsFor;
        break;
      case "goalsAgainst":
        comparison = right.goalsAgainst - left.goalsAgainst;
        break;
      case "goalDifferential":
        comparison = right.goalDifferential - left.goalDifferential;
        break;
      case "pointPercentage":
        if (left.pointPercentage == null)
          return right.pointPercentage == null ? 0 : 1;
        if (right.pointPercentage == null) return -1;
        comparison = right.pointPercentage - left.pointPercentage;
        break;
      case "streak":
        if (!left.streak) return right.streak ? 1 : 0;
        if (!right.streak) return -1;
        comparison = right.streak.length - left.streak.length;
        break;
      case "lastTen":
      case "home":
      case "away": {
        const recordKey =
          sort === "lastTen"
            ? "lastTen"
            : sort === "home"
              ? "homeRecord"
              : "awayRecord";
        const percentage = (entry: StandingsEntry) => {
          const record = entry[recordKey];
          if (!record) return null;
          const games = record.wins + record.losses + record.overtimeLosses;
          return games
            ? (2 * record.wins + record.overtimeLosses) / (2 * games)
            : null;
        };
        const a = percentage(left),
          b = percentage(right);
        if (a == null) return b == null ? 0 : 1;
        if (b == null) return -1;
        comparison = b - a;
        break;
      }
      case "points":
        comparison = right.points - left.points;
        break;
      default:
        comparison =
          (rankForView(right, view) ?? 999) - (rankForView(left, view) ?? 999);
    }
    if (comparison === 0) {
      return (
        (rankForView(left, view) ?? 999) - (rankForView(right, view) ?? 999) ||
        left.teamName.localeCompare(right.teamName)
      );
    }
    return applySortDirection(comparison, direction);
  });
}

export function formatSnapshotDate(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

export function capitalize(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

export const statusLabels: Record<string, string> = {
  D: "Division spot",
  WC: "Wild card",
  x: "Clinched playoffs",
  y: "Won division",
  z: "Won conference",
  p: "Won league",
  e: "Eliminated",
};

export function positionCode(team: StandingsEntry, hasRace: boolean) {
  const code = team.clinchIndicator?.toLowerCase();
  if (code && Object.hasOwn(statusLabels, code)) return code;
  if (!hasRace || team.gamesPlayed === 0) return null;
  if (team.wildcardRank === 0) return "D";
  return team.wildcardRank === 1 || team.wildcardRank === 2 ? "WC" : null;
}
