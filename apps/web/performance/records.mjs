import { performanceRoute, validRouteContext } from "../src/lib/performance-route-context.ts";

// Only template names are retained. Vercel envelopes can include cookies,
// request IDs, URLs, names and free text. Never save the original object.
export const routes = {
  home: "Home",
  "games/launch": "Open app",
  "games/day": "Change day",
  "games/day-back": "Return to previous day",
  "games/week": "Change week",
  "games/slate": "Schedule before opening game",
  "games/scoreboard": "First scoreboard",
  "games/open": "First game details",
  "games/return": "Back to schedule",
  "games/reopen": "Reopen game",
  "games/directory": "Games",
  "games/scheduled": "Upcoming games",
  "games/detail": "Game detail",
  "games/preview": "Game preview",
  "games/scoring": "Scoring",
  "games/team-stats": "Game team stats",
  "games/game-flow": "Game Flow",
  "games/shot-map": "Shot map",
  "games/box-score": "Box score",
  "games/lines": "Game lines",
  "standings/directory": "Standings",
  "teams/directory": "Teams",
  "teams/profile": "Team profile",
  "teams/game-log": "Team game log",
  "teams/lines": "Team lines",
  "players/directory": "Players",
  "players/skaters": "Skater stats",
  "players/goalies": "Goalie stats",
  "players/goalie-log": "Goalie game log",
  "players/profile": "Player profile",
  "players/game-log": "Player game log",
  "analytics/directory": "Advanced stats",
  "analytics/filters": "Advanced filters",
  "analytics/guide": "Stats guide",
  search: "Search",
  "search/results": "Search results",
  unknown: "Other reads",
};
for (const panel of ["scoring", "team-stats", "game-flow", "shot-map", "box-score", "lines"]) {
  routes["games/repeat-" + panel] = "Return to " + routes["games/" + panel];
}

const names = new Set(["PAGE_CONTENT", "NAV_CONTENT", "TAB_CONTENT", "SEARCH_CONTENT", "TTFB", "FCP", "LCP", "INP", "FID", "CLS"]);
const fields = {
  "web-vital": ["value", "debounceMs", "responseMs", "renderMs", "sessionMs", "previewMs"],
  "session-check": ["durationMs", "poolWaitMs", "heldMs"],
  "page-read": ["durationMs", "queries", "cacheHits", "cacheFills", "sharedReads", "maxPoolWaitMs", "maxExecutionMs", "maxQueued"],
  "page-budget": ["nodes", "bytes", "requests", "queries", "maxQueries"],
  "database-query": ["durationMs", "poolWaitMs", "executionMs", "queued", "rowCount"],
  "slow-database-query": ["durationMs", "poolWaitMs", "executionMs", "queued", "rowCount"],
  "database-query-error": ["durationMs", "poolWaitMs", "executionMs", "queued"],
  "database-pool-error": [],
  "browser-check": ["value", "trial"],
  "incomplete-check": ["trial"],
};

function timestamp(value) {
  if (typeof value !== "number" && typeof value !== "string") return;
  const date = new Date(typeof value === "string" && /^\d{13}$/.test(value) ? Number(value) : value);
  if (date.getUTCFullYear() >= 2000 && date.getUTCFullYear() < 2100) return date.toISOString();
}

function clean(raw, production, time) {
  if (typeof raw.event !== "string" || !Object.hasOwn(fields, raw.event)) return;
  if (production && ["archive", "fixture", "check"].includes(raw.source)) return;
  const source = production ? "production" : raw.source;
  if (!["archive", "fixture", "production", "check"].includes(source)) return;
  const check = raw.event === "browser-check" || raw.event === "incomplete-check";
  if (check !== (source === "check")) return;
  if (check && (!Number.isInteger(raw.trial) || raw.trial < 1 || raw.trial > 1000)) return;
  const recordedAt = timestamp(raw.recordedAt) ?? time;
  if (!recordedAt) return;
  const run = source === "production" ? recordedAt.slice(0, 10) : timestamp(raw.run);
  if (!run) return;
  const route = typeof raw.route === "string" && Object.hasOwn(routes, raw.route) ? raw.route
    : typeof raw.path === "string" ? performanceRoute(raw.path.split(/[?#]/, 1)[0]) : undefined;
  if ((!route || !Object.hasOwn(routes, route)) && !raw.event.includes("database")) return;
  const result = { source, recordedAt, run, route: route ?? "unknown", event: raw.event };
  if (raw.device === "desktop" || raw.device === "mobile") result.device = raw.device;
  if (raw.event === "session-check") {
    if (["first", "recent", "pause", "idle"].includes(raw.activity)) result.activity = raw.activity;
    if (["pdx1", "other"].includes(raw.sessionRegion)) result.sessionRegion = raw.sessionRegion;
    if (Number.isSafeInteger(raw.checkouts) && raw.checkouts > 0 &&
        Number.isSafeInteger(raw.newConnections) && raw.newConnections >= 0 && raw.newConnections <= raw.checkouts) {
      result.checkouts = raw.checkouts;
      result.newConnections = raw.newConnections;
    }
  }
  if (raw.event === "web-vital") {
    const local = (source === "archive" || source === "fixture") &&
      (raw.name === "SORT_CONTENT" || (raw.name === "GAME_CONTENT" && result.route.startsWith("games/")));
    if (!local && !names.has(raw.name)) return;
    result.name = raw.name;
    if (validRouteContext(raw)) {
      for (const field of ["routeView", "routeSubView", "routePhase", "gameStep"]) {
        if (raw[field]) result[field] = raw[field];
      }
    }
  }
  for (const field of fields[raw.event]) {
    const value = raw[field];
    if (Number.isFinite(value) && value >= 0 && value <= 1_000_000_000) {
      result[field] = Math.round(value * 1000) / 1000;
    }
  }
  const primary = fields[raw.event][0];
  if (primary && result[primary] === undefined) return;
  return result;
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}

/** Accept JSON, JSONL, Vercel message envelopes and the connector's log text. */
export function readRecords(text, production = false) {
  const rows = [];
  function visit(entry, time, depth = 0) {
    if (depth > 6 || !entry) return;
    if (Array.isArray(entry)) {
      for (const child of entry) visit(child, time, depth + 1);
    } else if (typeof entry === "string") {
      for (const line of entry.split("\n")) {
        const header = /^### (\S+)/.exec(line);
        if (header) time = timestamp(header[1]);
        const start = line.indexOf("{");
        if (start >= 0) visit(parseJson(line.slice(start)), time, depth + 1);
      }
    } else if (typeof entry === "object") {
      // The CLI can group several console entries under the same HTTP request.
      if (production && entry.environment && entry.environment !== "production") return;
      const when = timestamp(entry.timestampInMs ?? entry.timestamp ?? entry.createdAt ?? entry.time) ?? time;
      const row = clean(entry, production, when);
      if (row) rows.push(row);
      else if (production) {
        for (const field of ["message", "logs", "result", "text"]) visit(entry[field], when, depth + 1);
      }
    }
  }
  visit(parseJson(text) ?? text);
  return rows;
}

// Imported windows can overlap. Stable normalized values make re-imports safe.
export function mergeRecords(...batches) {
  const seen = new Map();
  for (const batch of batches) {
    for (const row of batch) seen.set(JSON.stringify(row), row);
  }
  return Array.from(seen.values()).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
}
