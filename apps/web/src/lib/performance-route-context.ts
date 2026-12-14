// Keep all dimensions finite. Never ship a search, entity ID, return URL or user label.
const paths = {
  "/": "home",
  "/games": "games/directory",
  "/games/[id]": "games/detail",
  "/standings": "standings/directory",
  "/players": "players/directory",
  "/players/[id]": "players/profile",
  "/players/[id]/games": "players/game-log",
  "/teams": "teams/directory",
  "/teams/[id]": "teams/profile",
  "/teams/[id]/games": "teams/game-log",
  "/analytics": "analytics/directory",
  "/analytics/guide": "analytics/guide",
  "/search": "search",
} as const;

export function performancePath(path: string) {
  const template = path.replace(/^\/(games|players|teams)\/\d+(?=\/|$)/, "/$1/[id]");
  return Object.hasOwn(paths, template) ? template as keyof typeof paths : undefined;
}

export function performanceRoute(path: string) {
  const template = performancePath(path);
  return template && paths[template];
}

const panels = ["scoring", "team-stats", "box-score", "game-flow", "shot-map", "lines"] as const;
type Panel = typeof panels[number];
export type GameStep = "launch" | "day" | "open" | "return" | "reopen" | Panel | `repeat-${Panel}`;
const gameSteps = new Set(["launch", "day", "open", "return", "reopen", ...panels, ...panels.map(id => "repeat-" + id)]);

export function gameStep(from: URL, to: URL): GameStep | undefined {
  const destination = performancePath(to.pathname);
  if (destination === "/games") {
    if (performancePath(from.pathname) === "/games/[id]") return "return";
    if (from.pathname === to.pathname && from.searchParams.get("date") !== to.searchParams.get("date")) return "day";
  }
  if (destination !== "/games/[id]") return;
  if (from.pathname !== to.pathname) return "open";
  const view = to.searchParams.get("view");
  if (view !== from.searchParams.get("view")) return panels.find(panel => panel === view);
}

export function repeatGameStep(step: GameStep | undefined): GameStep | undefined {
  const panel = panels.find(id => id === step);
  return panel ? `repeat-${panel}` : step;
}

// Coarse gaps on one server instance only. No account, device or request ID.
export function sessionActivity(previous: number | undefined, now: number) {
  if (previous === undefined) return "first";
  if (now - previous >= 300_000) return "idle";
  if (now - previous >= 10_000) return "pause";
  return "recent";
}

const views = new Set([
  "overall", "conference", "division", "wildcard", "browse", "basic", "leaders",
  "overview", "schedule", "skaters", "goalies", "advanced", "lines", "scoring",
  "box-score", "team-stats", "game-flow", "shot-map", "seasons", "trends",
  "strength", "careers",
]);
const subViews = new Set([
  "teams", "skaters", "goalies", "players", "shots", "combinations", "expected-goals", "progress",
]);
const phases = new Set(["regular", "playoffs"]);

export type PerformanceRouteContext = {
  routeView?: string;
  routeSubView?: string;
  routePhase?: string;
  gameStep?: string;
};

export function validRouteContext(context: PerformanceRouteContext) {
  return (context.routeView === undefined || views.has(context.routeView)) &&
    (context.routeSubView === undefined || subViews.has(context.routeSubView)) &&
    (context.routePhase === undefined || phases.has(context.routePhase)) &&
    (context.gameStep === undefined || gameSteps.has(context.gameStep));
}

export function performanceRouteContext(
  params: Pick<URLSearchParams, "get">,
): PerformanceRouteContext {
  const first = (keys: string[], allowed: Set<string>) =>
    keys.map(key => params.get(key)).find((value): value is string => value !== null && allowed.has(value));
  const routeView = first(["view", "section"], views);
  const routeSubView = first(["type", "advancedView", "display", "sos"], subViews);
  const routePhase = first(["phase"], phases);
  return {
    ...(routeView && { routeView }),
    ...(routeSubView && { routeSubView }),
    ...(routePhase && { routePhase }),
  };
}
