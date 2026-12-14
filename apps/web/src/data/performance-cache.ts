import "server-only";
import { gameSeasonId, seasonRead, sharedRead } from "./shared-cache";
import { getPlayerDetail as getPlayerDetailRead } from "./players";
import { getPlayerCareer as getPlayerCareerRead, getPlayerCareerAdvanced as readCareerAdvanced } from "./player-career";
import { getPlayerGameLog as getPlayerGameLogRead, listPlayerGameSeasonIds as listPlayerGameSeasonIdsRead } from "./game-logs";
import { getMatchup as getMatchupRead } from "./matchup";
import { getGameHeader as readHeader, getGameBoxScore as getGameBoxScoreRead, getGameTeamTotals as readTeamTotals, getTeamSchedule as getTeamScheduleRead, getGamesByDate as getGamesByDateRead, listGameDates as listGameDatesRead } from "./games";
import { getMoneyPuckTeamSeason as getMoneyPuckTeamSeasonRead } from "./advanced";
import { getMoneyPuckGameAnalytics as getMoneyPuckGameAnalyticsRead } from "./advanced-game";
import { getGamePlayByPlay as getGamePlayByPlayRead } from "./play-by-play";
import { listAdvancedSkaterLeaders as listAdvancedSkaterLeadersRead, listAdvancedGoalieLeaders as listAdvancedGoalieLeadersRead, listAdvancedTeamLeaders as listAdvancedTeamLeadersRead } from "./advanced-leaderboard";
import { teamLineRow } from "@/lib/team-lines";
import { listMoneyPuckSeasonUnits as listMoneyPuckSeasonUnitsRead } from "./season-units";

export const getPlayerDetail = sharedRead("getPlayerDetail-v1", getPlayerDetailRead, 300, ["statistics"]);
export const getPlayerCareer = sharedRead("getPlayerCareer-v3", getPlayerCareerRead, 300, ["statistics"]);
export const getPlayerCareerAdvanced = sharedRead("getPlayerCareerAdvanced-v1", readCareerAdvanced, 300, ["statistics"]);
export const getPlayerGameLog = seasonRead("getPlayerGameLog-v1", getPlayerGameLogRead, (_, season) => season);
export const listPlayerGameSeasonIds = sharedRead("listPlayerGameSeasonIds-v1", listPlayerGameSeasonIdsRead, 300, ["statistics"]);
const seasonOfGame = (game: number | { seasonId: number }) =>
  typeof game === "number" ? gameSeasonId(game) : game.seasonId;
export const getGameHeader = seasonRead("game-header-v1", readHeader, gameSeasonId);
export const getGameBoxScore = seasonRead("game-box-v2", getGameBoxScoreRead, seasonOfGame);
export const getGameTeamTotals = seasonRead("game-totals-v1", readTeamTotals, gameSeasonId);
export const getMatchup = seasonRead("game-matchup-v1", getMatchupRead, game => game.seasonId, ["games"]);
export const getTeamSchedule = seasonRead("getTeamSchedule-v1", getTeamScheduleRead, (_, season) => season);
export const getGamesByDate = seasonRead("getGamesByDate-v1", getGamesByDateRead, season => season);
export const listGameDates = seasonRead("listGameDates-v2", listGameDatesRead, season => season);
export const getMoneyPuckTeamSeason = seasonRead("getMoneyPuckTeamSeason-v3", getMoneyPuckTeamSeasonRead, (_, season) => season);
export const getMoneyPuckGameAnalytics = seasonRead("getMoneyPuckGameAnalytics-v2", getMoneyPuckGameAnalyticsRead, seasonOfGame);
export const getGamePlayByPlay = seasonRead("getGamePlayByPlay-v2", getGamePlayByPlayRead, gameSeasonId);
export const listAdvancedSkaterLeaders = seasonRead("listAdvancedSkaterLeaders-v3", listAdvancedSkaterLeadersRead, season => season);
export const listAdvancedGoalieLeaders = seasonRead("listAdvancedGoalieLeaders-v2", listAdvancedGoalieLeadersRead, season => season);
export const listAdvancedTeamLeaders = seasonRead("listAdvancedTeamLeaders-v4", listAdvancedTeamLeadersRead, season => season);
export const listMoneyPuckSeasonUnits = seasonRead("team-lines-v3",
  async (...args: Parameters<typeof listMoneyPuckSeasonUnitsRead>) =>
    (await listMoneyPuckSeasonUnitsRead(...args)).map(teamLineRow),
  season => season,
);

import { getMoneyPuckPlayerSeasons as advancedPlayers } from "./advanced";
export const getMoneyPuckPlayerSeasons = seasonRead("comparison-advanced-v1", advancedPlayers, (_, season) => season);
