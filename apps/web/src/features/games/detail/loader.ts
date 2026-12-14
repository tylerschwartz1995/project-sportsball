import { withReadContext } from "@/data/read-context";
import { parseNhlId } from "@/contracts/entity";
import {
  getGameHeader, getGameBoxScore, getGameTeamTotals, getGamePlayByPlay,
  getMatchup, getMoneyPuckGameAnalytics,
} from "@/data/performance-cache";
import { notFound } from "next/navigation";
import "server-only";
import { GamePageProps, firstValue, normalizeGameView, parseGameView } from './logic';
async function loadGamePageData({
  params,
  searchParams,
}: GamePageProps) {
  const [routeParams, pageParams] = await Promise.all([params, searchParams]);
  const nhlGameId = parseNhlId(routeParams.id);
  if (nhlGameId === null) {
    notFound();
  }
  const parsedView = parseGameView(firstValue(pageParams.view));
  const requestedView = parsedView === "advanced" ? (firstValue(pageParams.advancedView) === "shots" ? "shot-map" : firstValue(pageParams.advancedView) === "combinations" ? "lines" : firstValue(pageParams.advancedView) === "players" ? "box-score" : "team-stats") : parsedView;
  const header = await getGameHeader(nhlGameId);
  if (!header) notFound();
  const { game, availability } = header;
  const completed = game.state === "FINAL" || game.state === "OFF";
  const view = normalizeGameView(requestedView, availability);
  const hasBoxScore = availability.boxScore;
  const matchup = game.state === "FUT" || game.state === "PRE"
    ? withReadContext("games/preview", () => getMatchup(game))
    : null;
  const tabs = matchup ? [] : [
    availability.scoring
      ? {
        id: "scoring" as const,
        label: "Scoring",
        href: `/games/${game.nhlGameId}?view=scoring`,
      }
      : null,
    availability.advanced
      ? { id: "team-stats" as const, label: "Team Stats", href: `/games/${game.nhlGameId}?view=team-stats` } : null,
    hasBoxScore
      ? {
        id: "box-score" as const,
        label: "Box Score",
        href: `/games/${game.nhlGameId}?view=box-score`,
      }
      : null,
    availability.scoring || availability.advanced
      ? { id: "game-flow" as const, label: "Game Flow", href: `/games/${game.nhlGameId}?view=game-flow` } : null,
    availability.advanced
      ? { id: "shot-map" as const, label: "Shot Map", href: `/games/${game.nhlGameId}?view=shot-map` } : null,
    availability.advanced
      ? { id: "lines" as const, label: "Lines", href: `/games/${game.nhlGameId}?view=lines` } : null,
  ].filter((tab): tab is NonNullable<typeof tab> => tab !== null);
  // Let the score and tabs stream before the selected panel. Both shot views
  // reuse one read, as do the scoring summary and game-flow goal annotations.
  const content = tabs.length ? withReadContext("games/" + view, () => Promise.all([
    view === "scoring" ? null : getMoneyPuckGameAnalytics(game,
      view === "lines" ? "combinations" : view === "team-stats" ? "teams" :
      view === "box-score" ? "players" : "shots"),
    availability.scoring && (view === "scoring" || view === "game-flow")
      ? getGamePlayByPlay(nhlGameId, "scoring")
      : { nhlGameId, events: [] },
    view === "box-score" && hasBoxScore ? getGameBoxScore(game) : null,
    view === "team-stats" ? getGameTeamTotals(nhlGameId) : [],
  ])) : null;
  if (content) {
    // A separately committed fallback can hold even a fast panel for ~300 ms.
    // Give immediately available panels a frame to join the header response.
    // Previews never wait, and slower queries still stream independently.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([content, new Promise(resolve => { timer = setTimeout(resolve, 16); })]);
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    game,
    matchup,
    completed,
    tabs,
    view,
    hasBoxScore,
    content,
  } as const;
}

export function loadGamePage(...args: Parameters<typeof loadGamePageData>) {
  return withReadContext("games/detail", () => loadGamePageData(...args));
}
