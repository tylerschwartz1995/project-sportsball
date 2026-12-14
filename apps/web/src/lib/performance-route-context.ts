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
};

export function validRouteContext(context: PerformanceRouteContext) {
  return (context.routeView === undefined || views.has(context.routeView)) &&
    (context.routeSubView === undefined || subViews.has(context.routeSubView)) &&
    (context.routePhase === undefined || phases.has(context.routePhase));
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
