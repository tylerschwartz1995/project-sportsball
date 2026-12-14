import { readyWithin } from "@/lib/ready-within";
import { withReadContext } from "@/data/read-context";
import { parseNhlId } from "@/contracts/entity";
import {
  getGameHeader, getGameBoxScore, getGameTeamTotals, getGamePlayByPlay,
  getMatchup, getMoneyPuckGameAnalytics,
} from "@/data/performance-cache";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import "server-only";
import { GamePageProps, firstValue, normalizeGameView, requestedGameView } from './logic';
async function loadGamePageData({
  params,
  searchParams,
}: GamePageProps) {
  const [routeParams, pageParams] = await Promise.all([params, searchParams]);
  const nhlGameId = parseNhlId(routeParams.id);
  if (nhlGameId === null) {
    notFound();
  }
  const requestedView = requestedGameView(firstValue(pageParams.view), firstValue(pageParams.advancedView));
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
  // A tab change already has a usable scoreboard. Let the transition keep
  // it in place until the new tab is ready. Committing an intermediate
  // fallback can cost another ~300 ms even when the response is complete.
  const switching = content && pageParams.view && (await headers()).get("sec-fetch-dest") !== "document";
  if (switching) await content;
  // On entry, fast reads return immediately. A slow game or preview can
  // still show the score or teams before the selected details arrive.
  const panel: Promise<unknown> | null = matchup ?? content;
  const streamPanel = !switching && panel !== null && (await readyWithin(panel, 150)) === undefined;
  return {
    game,
    matchup,
    streamPanel,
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
