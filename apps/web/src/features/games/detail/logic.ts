
export type GameView = "scoring" | "box-score" | "game-flow" | "team-stats" | "lines" | "shot-map" | "advanced";

export type GamePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    view?: string | string[];
    advancedView?: string | string[];
  }>;
};

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

export function formatTimeOnIce(seconds: number | null): string {
  if (seconds === null) {
    return "—";
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function formatSavePercentage(value: number | null): string {
  return value === null ? "—" : value.toFixed(3).replace(/^0/, "");
}

export function finalLabel(lastPeriodType: string | null): string {
  return lastPeriodType && lastPeriodType !== "REG"
    ? `Final · ${lastPeriodType}`
    : "Final";
}

export function parseGameView(value: string | undefined): GameView {
  return value === "team-stats" || value === "lines" || value === "shot-map" || value === "scoring" || value === "box-score" || value === "game-flow" || value === "advanced"
    ? value
    : "scoring";
}

export function requestedGameView(view: string | undefined, advanced: string | undefined) {
  const parsed = parseGameView(view);
  if (parsed !== "advanced") return parsed;
  if (advanced === "shots") return "shot-map";
  if (advanced === "combinations") return "lines";
  if (advanced === "players") return "box-score";
  return "team-stats";
}

export function normalizeGameView(
  view: GameView,
  availability: {
    scoring: boolean;
    boxScore: boolean;
    advanced: boolean;
  },
): GameView {
  if ((view === "team-stats" || view === "lines" || view === "shot-map") && availability.advanced) return view;
  if (view === "game-flow" && (availability.scoring || availability.advanced)) return view;
  if (view === "scoring" && availability.scoring) return view;
  if (view === "box-score" && availability.boxScore) return view;
  if (view === "advanced" && availability.advanced) return "team-stats";
  if (availability.scoring) return "scoring";
  if (availability.boxScore) return "box-score";
  return "team-stats";
}

export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// Group visually similar primary accents from styles/team-colors.css.
// Only the visiting team switches to its alternate in a shared group.
const accentGroups = [
  ["CAR", "CGY", "CHI", "COL", "DET", "FLA", "MTL", "NJD", "OTT", "WSH"],
  ["BUF", "CBJ", "NYI", "NYR", "STL", "TBL", "TOR", "VAN", "WPG"],
  ["BOS", "NSH", "PIT", "VGK"],
  ["ANA", "EDM", "PHI"],
  ["DAL", "MIN", "SEA", "SJS"],
];

export function matchupColorsClash(away: string, home: string) {
  return accentGroups.some(group => group.includes(away) && group.includes(home));
}
