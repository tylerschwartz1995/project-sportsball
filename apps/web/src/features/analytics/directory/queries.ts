import "server-only";
import { listAdvancedTeamLeaders } from "@/data/performance-cache";
import { eligibleLeaders, listAdvancedGoalieLeaders, listAdvancedSkaterLeaders } from "@/data/advanced-leaderboard";
import { seasonRead } from "@/data/shared-cache";
import type { GoalieTableRow, SkaterTableRow } from "@/contracts/advanced-leaderboard";
import type { LeaderboardType, Situation, LeaderboardRows } from "./logic";

function skaterRow({
  player, team, gamesPlayed, iceTimeSeconds, pointsPer60, individualExpectedGoalsPer60,
  onIceExpectedGoalsPercentage, onIceCorsiPercentage, onIceHighDangerExpectedGoalsPercentage, hitsPer60,
}: SkaterTableRow) {
  return {
    player, team, gamesPlayed, iceTimeSeconds, pointsPer60, individualExpectedGoalsPer60,
    onIceExpectedGoalsPercentage, onIceCorsiPercentage, onIceHighDangerExpectedGoalsPercentage, hitsPer60,
  };
}

function goalieRow({
  player, team, gamesPlayed, iceTimeSeconds, goalsSavedAboveExpected, expectedGoalsAgainstPer60, reboundsPer60,
}: GoalieTableRow) {
  return {
    player, team, gamesPlayed, iceTimeSeconds, goalsSavedAboveExpected, expectedGoalsAgainstPer60, reboundsPer60,
  };
}

const rankedSkaters = seasonRead("skater-rankings-v1", async (season: number, situation: Situation) =>
  (await listAdvancedSkaterLeaders(season, situation, 0, "season")).map(skaterRow), season => season);
const rankedGoalies = seasonRead("goalie-rankings-v1", async (season: number, situation: Situation) =>
  (await listAdvancedGoalieLeaders(season, situation, 0, "season")).map(goalieRow), season => season);

export async function loadLeaderboard(
  type: LeaderboardType,
  seasonId: number,
  situation: Situation,
  minimumIceTimeSeconds: number,
  gameType: number,
  filters: { query?: string; position?: string } = {},
): Promise<LeaderboardRows> {
  if (type === "teams") {
    const teams = await listAdvancedTeamLeaders(seasonId, situation, gameType);
    return [...teams].sort((left, right) => left.team.name.localeCompare(right.team.name));
  }
  // Preserve PostgreSQL case folding for text search. No search text in the
  // shared cache, only a regular-season ranking per situation and player type.
  if (type === "goalies") {
    if (filters.query) {
      return (await listAdvancedGoalieLeaders(seasonId, situation, minimumIceTimeSeconds, 200, filters)).map(goalieRow);
    }
    return eligibleLeaders(await rankedGoalies(seasonId, situation), minimumIceTimeSeconds);
  }
  if (filters.query) {
    return (await listAdvancedSkaterLeaders(seasonId, situation, minimumIceTimeSeconds, 200, filters)).map(skaterRow);
  }
  return eligibleLeaders(await rankedSkaters(seasonId, situation), minimumIceTimeSeconds, filters.position);
}
