import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());

vi.mock("@/data/database", () => ({
  query: queryMock,
}));

import {
  getGameBoxScore,
  getGameSummary,
  getGameHeader,
  getGamesByDate,
  getTeamSchedule,
  listGameDates,
  listTeamScheduleSeasonIds,
} from "@/data/games";

describe("game queries", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("lists dates in a stable order independent of the database clock", async () => {
    queryMock.mockResolvedValue([
      { game_date: "2026-06-14", game_count: 1, has_results: false },
      { game_date: "2026-06-11", game_count: 1, has_results: true },
    ]);

    await expect(listGameDates(20252026)).resolves.toEqual([
      { date: "2026-06-14", gameCount: 1, hasResults: false },
      { date: "2026-06-11", gameCount: 1, hasResults: true },
    ]);
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("ORDER BY game_date DESC"),
      [20252026, null, null],
    );
    expect(queryMock.mock.calls[0][0]).not.toContain("CURRENT_DATE");
  });

  it("maps both teams and nullable result fields for one game", async () => {
    queryMock.mockResolvedValue([
      {
        id: 42,
        nhl_game_id: 2025030416,
        season_id: 20252026,
        game_type: 3,
        game_date: "2026-06-14",
        start_time_utc: "2026-06-14 00:00:00+00",
        state: "OFF",
        last_period_type: "REG",
        away_team_id: 7,
        away_nhl_team_id: 12,
        away_abbreviation: "CAR",
        away_name: "Carolina Hurricanes",
        away_wins: 16,
        away_losses: 6,
        away_overtime_losses: 0,
        away_score: 3,
        away_shots_on_goal: 29,
        home_team_id: 31,
        home_nhl_team_id: 54,
        home_abbreviation: "VGK",
        home_name: "Vegas Golden Knights",
        home_wins: 14,
        home_losses: 8,
        home_overtime_losses: 0,
        home_score: 0,
        home_shots_on_goal: 24,
      },
    ]);

    const result = await getGamesByDate(20252026, "2026-06-14");

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("game.game_date = $2::date"),
      [20252026, "2026-06-14", null],
    );
    const gameQuery = queryMock.mock.calls[0]?.[0] as string;
    expect(gameQuery).toContain("record_game.game_type = game.game_type");
    expect(gameQuery).toContain("<= (game.start_time_utc, game.nhl_id)");
    expect(gameQuery).toContain("IN ('OT', 'SO')");
    expect(result[0]).toMatchObject({
      nhlGameId: 2025030416,
      gameType: 3,
      awayTeam: {
        abbreviation: "CAR",
        record: { wins: 16, losses: 6, overtimeLosses: 0 },
        score: 3,
      },
      homeTeam: {
        abbreviation: "VGK",
        record: { wins: 14, losses: 8, overtimeLosses: 0 },
        score: 0,
      },
    });
  });

  it("filters dates and games by season phase when requested", async () => {
    queryMock.mockResolvedValue([]);

    await listGameDates(20252026, 3);
    await getGamesByDate(20252026, "2026-06-14", 3);

    expect(queryMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("game_type = $2"),
      [20252026, 3, null],
    );
    expect(queryMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("game.game_type = $3"),
      [20252026, "2026-06-14", 3],
    );
  });

  it("limits schedule dates to a selected team", async () => {
    queryMock.mockResolvedValue([]);

    await listGameDates(20252026, 2, 23);

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("away_team_id"),
      [20252026, 2, 23],
    );
    expect(queryMock.mock.calls[0]?.[0]).toContain("home_team_id");
  });

  it("loads a team's complete selected-season schedule and phase", async () => {
    queryMock.mockResolvedValue([]);

    await getTeamSchedule(8, 20252026, 2);

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("game.season_id = $2"),
      [8, 20252026, 2],
    );
    const scheduleQuery = queryMock.mock.calls[0]?.[0] as string;
    expect(scheduleQuery).toContain("game.game_type = $3");
    expect(scheduleQuery).toContain("away_team.nhl_id = $1");
    expect(scheduleQuery).toContain("home_team.nhl_id = $1");
    expect(scheduleQuery).not.toContain("game.start_time_utc > NOW()");
    expect(scheduleQuery).toContain("ORDER BY game.start_time_utc");
  });

  it("lists schedule seasons even when team statistics are unavailable", async () => {
    queryMock.mockResolvedValue([
      { season_id: 20262027 },
      { season_id: 20252026 },
    ]);

    await expect(listTeamScheduleSeasonIds(8)).resolves.toEqual([
      20262027,
      20252026,
    ]);
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("SELECT DISTINCT game.season_id"),
      [8],
    );
  });

  it("groups skaters and goalies under the correct box-score team", async () => {
    queryMock
      .mockResolvedValueOnce([
        {
          id: 42,
          nhl_game_id: 2025030416,
          season_id: 20252026,
          game_type: 3,
          game_date: "2026-06-14",
          start_time_utc: "2026-06-14 00:00:00+00",
          state: "OFF",
          last_period_type: "REG",
          away_team_id: 16,
          away_nhl_team_id: 12,
          away_abbreviation: "CAR",
          away_name: "Carolina Hurricanes",
          away_wins: 16,
          away_losses: 6,
          away_overtime_losses: 0,
          away_score: 3,
          away_shots_on_goal: 23,
          home_team_id: 11096,
          home_nhl_team_id: 54,
          home_abbreviation: "VGK",
          home_name: "Vegas Golden Knights",
          home_wins: 14,
          home_losses: 8,
          home_overtime_losses: 0,
          home_score: 0,
          home_shots_on_goal: 22,
        },
      ])
      .mockResolvedValueOnce([
        {
          team_id: 16,
          nhl_player_id: 8482809,
          player_name: "Jackson Blake",
          sweater_number: 53,
          position: "R",
          goals: 1,
          assists: 1,
          points: 2,
          plus_minus: 2,
          penalty_minutes: 0,
          hits: 1,
          power_play_goals: 0,
          shots_on_goal: 3,
          faceoff_win_percentage: null,
          blocked_shots: 0,
          giveaways: 0,
          takeaways: 1,
          shifts: 20,
          time_on_ice_seconds: 872,
        },
      ])
      .mockResolvedValueOnce([
        {
          team_id: 16,
          nhl_player_id: 8481035,
          player_name: "Brandon Bussi",
          sweater_number: 32,
          starter: true,
          decision: "W",
          goals_against: 0,
          shots_against: 22,
          saves: 22,
          save_percentage: 1,
          even_strength_goals_against: 0,
          even_strength_saves: 18,
          power_play_goals_against: 0,
          power_play_saves: 4,
          shorthanded_goals_against: 0,
          shorthanded_saves: 0,
          time_on_ice_seconds: 3600,
        },
      ]);

    const result = await getGameBoxScore(2025030416);

    expect(queryMock).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      nhlGameId: 2025030416,
      awayTeam: {
        abbreviation: "CAR",
        record: { wins: 16, losses: 6, overtimeLosses: 0 },
        skaters: [
          {
            nhlPlayerId: 8482809,
            name: "Jackson Blake",
            points: 2,
          },
        ],
        goalies: [
          {
            name: "Brandon Bussi",
            decision: "W",
            saves: 22,
          },
        ],
      },
      homeTeam: {
        abbreviation: "VGK",
        record: { wins: 14, losses: 8, overtimeLosses: 0 },
        skaters: [],
        goalies: [],
      },
    });
  });

  it("loads game chrome without player box-score rows", async () => {
    queryMock.mockResolvedValueOnce([
      {
        id: 42,
        nhl_game_id: 2025030416,
        season_id: 20252026,
        game_type: 3,
        game_date: "2026-06-14",
        start_time_utc: "2026-06-14 00:00:00+00",
        state: "OFF",
        last_period_type: "REG",
        away_team_id: 16,
        away_nhl_team_id: 12,
        away_abbreviation: "CAR",
        away_name: "Carolina Hurricanes",
        away_wins: 16,
        away_losses: 6,
        away_overtime_losses: 0,
        away_score: 3,
        away_shots_on_goal: 23,
        home_team_id: 11096,
        home_nhl_team_id: 54,
        home_abbreviation: "VGK",
        home_name: "Vegas Golden Knights",
        home_wins: 14,
        home_losses: 8,
        home_overtime_losses: 0,
        home_score: 0,
        home_shots_on_goal: 22,
      },
    ]);

    await expect(getGameSummary(2025030416)).resolves.toMatchObject({
      nhlGameId: 2025030416,
      awayTeam: { abbreviation: "CAR" },
    });
    expect(queryMock).toHaveBeenCalledOnce();
    expect(queryMock.mock.calls[0]?.[0]).not.toContain("player_game_stats AS stats");
  });

  it("checks game-view availability with one bounded query", async () => {
    queryMock.mockResolvedValueOnce([
      { scoring: true, box_score: true, advanced: false },
    ]);

    await expect(getGameHeader(2025030416)).resolves.toMatchObject({ availability: {
      scoring: true,
      boxScore: true,
      advanced: false,
    } });
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("FROM game_events AS event"),
      [2025030416],
    );
    expect(queryMock.mock.calls[0]?.[0]).toContain(
      "FROM moneypuck_team_game_stats AS advanced",
    );
  });
});
