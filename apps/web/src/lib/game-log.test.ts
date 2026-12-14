import { describe, expect, it } from "vitest";
import type { TeamGameLogEntry } from "@/contracts/game-log";
import { sortTeamGames } from "@/features/teams/game-log/logic";
import { formatDate } from "./game-log";

describe("selected game log", () => {
  const game: TeamGameLogEntry = {
    nhlGameId: 1, gameDate: "2026-01-05", gameType: 2, isHome: true,
    opponent: { nhlTeamId: 6, abbreviation: "BOS", name: "Boston Bruins" },
    score: 2, opponentScore: 1, result: "W", lastPeriodType: "REG",
    shotsOnGoal: 25, opponentShotsOnGoal: 24, hits: null,
    fiveOnFiveXGoalsPercentage: null, fiveOnFiveXGoalsFor: null, fiveOnFiveXGoalsAgainst: null,
  };
  const games = [
    game,
    { ...game, nhlGameId: 2, gameDate: "2025-12-12", hits: 0 },
    { ...game, nhlGameId: 3, gameDate: "2025-10-31", hits: 2 },
  ];

  it("uses the game calendar date across years and leaves recent form unchanged", () => {
    expect(formatDate(game.gameDate)).toBe("Jan 5, 2026");
    expect(sortTeamGames(games, "date", "asc").map(g => g.nhlGameId)).toEqual([3, 2, 1]);
    expect(games.map(g => g.nhlGameId)).toEqual([1, 2, 3]);
  });

  it("keeps ties in log order and missing observations below zero", () => {
    expect(sortTeamGames(games, "hits", "asc").map(g => g.nhlGameId)).toEqual([2, 3, 1]);
    expect(sortTeamGames(games, "hits", "desc").map(g => g.nhlGameId)).toEqual([3, 2, 1]);
    expect(sortTeamGames(games, "opponent", "asc")).toEqual(games);
  });
});
