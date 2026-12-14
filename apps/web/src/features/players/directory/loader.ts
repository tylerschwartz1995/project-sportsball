import "server-only";
import { parseSeasonId } from "@/contracts/season";
import { gameTypeForPhase, parseSeasonPhase } from "@/contracts/season-phase";
import { listCachedSeasons } from "@/data/page-cache";
import { listDirectoryPlayers, listPlayerLeaders } from "@/data/players";
import { withReadContext } from "@/data/read-context";
import { seasonRead } from "@/data/shared-cache";
import { packDirectory } from "@/lib/player-directory-data";
import { firstQueryValue, normalizeSearch } from "@/lib/directory";
import { parsePlayerPositionFilter } from "@/lib/player-position";
import type { PlayersPageProps } from "./logic";

const getLeaders = seasonRead("player-leaders-v2", listPlayerLeaders, season => season);

async function loadDirectory(options: Parameters<typeof listDirectoryPlayers>[0]) {
  return packDirectory(await listDirectoryPlayers(options));
}

const getDirectory = seasonRead("player-table-v2", loadDirectory, options => options.seasonId);

async function loadPlayersPageData({ searchParams }: PlayersPageProps) {
  const params = await searchParams;
  const seasons = await listCachedSeasons();
  const parsedSeason = parseSeasonId(firstQueryValue(params.season));
  const selectedSeason =
    seasons.find((season) => season.id === parsedSeason) ?? seasons[0];
  const phase = parseSeasonPhase(firstQueryValue(params.phase));
  const view = firstQueryValue(params.view);
  const showLeaders = view === "leaders" || (!view &&
    ![params.type, params.q, params.position, params.sort, params.page].some(Boolean));
  const leaders = selectedSeason && showLeaders
    ? await getLeaders(selectedSeason.id, gameTypeForPhase(phase))
    : null;
  const query = normalizeSearch(firstQueryValue(params.q));
  const category =
    firstQueryValue(params.type) === "goalies" ? "goalies" : "skaters";
  const position = category === "skaters"
    ? parsePlayerPositionFilter(firstQueryValue(params.position))
    : "";

  // Only cache fixed filters. Free text bypasses the cache, and neither page
  // number nor sort order changes the matching players.
  const players = selectedSeason && !showLeaders
    ? await (query ? loadDirectory : getDirectory)({
        seasonId: selectedSeason.id, gameType: gameTypeForPhase(phase),
        category, query, position,
      })
    : [];

  return { leaders, selectedSeason, phase, seasons, category, query, position, players } as const;
}

export function loadPlayersPage(...args: Parameters<typeof loadPlayersPageData>) {
  return withReadContext("players/directory", () => loadPlayersPageData(...args));
}
