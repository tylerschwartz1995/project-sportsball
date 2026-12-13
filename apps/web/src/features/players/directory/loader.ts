import { withReadContext } from "@/data/read-context";
import type {
  GoalieSeasonSummary,
  SkaterSeasonSummary
} from "@/contracts/player";
import { parseSeasonId } from "@/contracts/season";
import {
  gameTypeForPhase,
  parseSeasonPhase
} from "@/contracts/season-phase";
import { listCachedSeasons } from "@/data/page-cache";
import {
  listPlayerLeaders,
  listGoalieDirectoryPage,
  listSkaterDirectoryPage
} from "@/data/players";
import {
  firstQueryValue,
  normalizeSearch,
  parsePage,
  parseSortDirection,
} from "@/lib/directory";
import {
  parsePlayerPositionFilter
} from "@/lib/player-position";
import {
  goalieSortOptions,
  skaterSortOptions,
} from "@/lib/player-sort-options";
import "server-only";
import { emptyDirectoryPage, parseMinimum, PlayersPageProps } from './logic';
import { sharedRead } from "@/data/shared-cache";

const getLeaders = sharedRead("player-leaders-v1", listPlayerLeaders, 300, ["statistics"]);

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
  const sortOptions =
    category === "goalies" ? goalieSortOptions : skaterSortOptions;
  const requestedSort = firstQueryValue(params.sort);
  const sort = sortOptions.some((option) => option.value === requestedSort)
    ? requestedSort!
    : category === "goalies"
      ? "savePercentage"
      : "points";
  const direction = parseSortDirection(
    firstQueryValue(params.dir),
    sort === "name" ? "asc" : "desc",
  );
  const requestedPage = parsePage(firstQueryValue(params.page));
  const position =
    category === "skaters"
      ? parsePlayerPositionFilter(firstQueryValue(params.position))
      : "";
  const filters = {
    minGames: "0",
    minGoals: "0", minAssists: "0", minPoints: "0", minWins: "0", minSavePercentage: "0",
    country: "", region: "", city: "",
  };
  const minGames = parseMinimum(filters.minGames);
  const minGoals = parseMinimum(filters.minGoals);
  const minAssists = parseMinimum(filters.minAssists);
  const minPoints = parseMinimum(filters.minPoints);
  const minWins = parseMinimum(filters.minWins);
  const minSavePercentage = parseMinimum(filters.minSavePercentage);
  let skaterPage = emptyDirectoryPage<SkaterSeasonSummary>();
  let goaliePage = emptyDirectoryPage<GoalieSeasonSummary>();
  if (!showLeaders && selectedSeason && category === "skaters") {
    skaterPage = await listSkaterDirectoryPage({
      seasonId: selectedSeason.id,
      gameType: gameTypeForPhase(phase),
      query,
      position,
      sort,
      direction,
      requestedPage,
      minGames,
      minGoals,
      minAssists,
      minPoints,
      country: filters.country,
      region: filters.region,
      city: filters.city,
    });
  } else if (!showLeaders && selectedSeason) {
    goaliePage = await listGoalieDirectoryPage({
      seasonId: selectedSeason.id,
      gameType: gameTypeForPhase(phase),
      query,
      sort,
      direction,
      requestedPage,
      minGames,
      minWins,
      minSavePercentage,
      country: filters.country,
      region: filters.region,
      city: filters.city,
    });
  }
  const locations =
    category === "skaters" ? skaterPage.locations : goaliePage.locations;
  const contextParams = showLeaders ? { view: "leaders", phase } : {
    view: "basic",
    phase,
    type: category,
    q: query,
    position,
    sort,
    dir: direction,
  };
  return {
    leaders,
    selectedSeason,
    phase,
    seasons,
    contextParams,
    category,
    query,
    position,
    sort,
    direction,
    locations,
    filters,
    skaterPage,
    goaliePage,
    minGames,
  } as const;
}

export function loadPlayersPage(...args: Parameters<typeof loadPlayersPageData>) {
  return withReadContext("players/directory", () => loadPlayersPageData(...args));
}
