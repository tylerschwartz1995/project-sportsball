import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());

vi.mock("@/data/database", () => ({
  query: queryMock,
}));

import {
  getTeamIdentityForSeason,
  getTeamSeasonProfile,
  listTeamsBySeason,
  listTeamRecords,
  getTeamSeasonDetail,
  listTeamSeasons,
} from "@/data/teams";

describe("listTeamsBySeason", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("reads the season record and regular-season grouping without scanning individual games", async () => {
    queryMock.mockResolvedValue([]);
    await listTeamRecords(20252026, 3);
    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(queryMock.mock.calls[0][1]).toEqual([20252026, 3]);
    expect(queryMock.mock.calls[0][0]).toContain("official_standings_snapshots");
    expect(queryMock.mock.calls[0][0]).not.toMatch(/game_events|team_game_stats|player_game_stats|goalie_game_stats/);
  });

  it("only reads the five skater leaders for overview and limits roster work by tab", async () => {
    queryMock.mockResolvedValue([]);
    for (const view of ["overview", "skaters", "goalies"] as const) {
      queryMock.mockClear();
      await getTeamSeasonDetail(6, 20252026, 2, view);
      expect(queryMock).toHaveBeenCalledTimes(2);
      expect(queryMock.mock.calls[0][0]).not.toContain("game_events");
      if (view === "overview") {
        expect(queryMock.mock.calls[1][0]).toContain("LIMIT 5");
        expect(queryMock.mock.calls[1][0]).not.toContain("player_game_stats");
        expect(queryMock.mock.calls[1][0]).not.toContain("moneypuck");
      } else {
        expect(queryMock.mock.calls[1][0]).toContain(view === "skaters" ? "player_game_stats" : "official_goalie_season_stats");
        expect(queryMock.mock.calls[1][0]).toContain(view === "skaters" ? "mp.situation = '5on5'" : "mp.situation = 'all'");
        expect(queryMock.mock.calls[1][0]).toContain("mp.team_id = split.team_id");
        expect(queryMock.mock.calls[1][0]).toContain("mp.player_id = split.player_id");
        expect(queryMock.mock.calls[1][0]).toContain("mp.season_id = split.season_id");
      }
    }
  });

  it("keeps regular-season advanced joins off playoff and API reads", async () => {
    queryMock.mockResolvedValue([]);
    await getTeamSeasonDetail(6, 20252026, 3, "skaters");
    await getTeamSeasonDetail(6, 20252026, 3, "goalies");
    await getTeamSeasonDetail(6, 20252026);
    expect(queryMock.mock.calls.every(([sql]) => !sql.includes("moneypuck"))).toBe(true);
  });

  it("maps historical identity and derived team totals", async () => {
    queryMock.mockResolvedValue([
      {
        team_id: 16,
        nhl_team_id: 12,
        franchise_id: 26,
        abbreviation: "CAR",
        team_name: "Carolina Hurricanes",
        season_id: 20252026,
        game_type: 2,
        games_played: 82,
        wins: 53,
        losses: 29,
        regulation_wins: 45,
        overtime_wins: 5,
        shootout_wins: 3,
        regulation_losses: 22,
        overtime_losses: 5,
        shootout_losses: 2,
        standings_points: 113,
        goals_for: 296,
        goals_against: 240,
        shots_for: 2600,
        shots_against: 2100,
      },
    ]);

    const result = await listTeamsBySeason(20252026);

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("stats.season_id = $1"),
      [20252026, 2],
    );
    expect(result[0]).toMatchObject({
      team: {
        nhlTeamId: 12,
        abbreviation: "CAR",
        name: "Carolina Hurricanes",
      },
      stats: {
        seasonId: 20252026,
        standingsPoints: 113,
        goalsFor: 296,
      },
    });
  });

  it("selects playoff team totals when requested", async () => {
    queryMock.mockResolvedValue([]);

    await listTeamsBySeason(20252026, 3);

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("stats.game_type = $2"),
      [20252026, 3],
    );
  });
});

describe("listTeamSeasons", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("resolves schedule-only and statistical seasons together for profiles and logs", async () => {
    queryMock.mockResolvedValue([
      { id: 20262027, start_year: 2026, end_year: 2027, has_schedule: true, has_stats: false },
      { id: 20252026, start_year: 2025, end_year: 2026, has_schedule: true, has_stats: true },
    ]);

    await expect(listTeamSeasons(54)).resolves.toMatchObject([
      { season: { id: 20262027, label: "2026–27" }, hasSchedule: true, hasStats: false },
      { season: { id: 20252026, label: "2025–26" }, hasSchedule: true, hasStats: true },
    ]);
    expect(queryMock).toHaveBeenCalledOnce();
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining("WHERE nhl_id = $1"), [54]);
  });
});

describe("getTeamIdentityForSeason", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("uses the historical identity without requiring season statistics", async () => {
    queryMock.mockResolvedValue([
      {
        team_id: 7,
        nhl_team_id: 8,
        franchise_id: 1,
        abbreviation: "MTL",
        team_name: "Montréal Canadiens",
      },
    ]);

    await expect(getTeamIdentityForSeason(8, 20262027)).resolves.toEqual({
      id: 7,
      nhlTeamId: 8,
      franchiseId: 1,
      abbreviation: "MTL",
      name: "Montréal Canadiens",
    });
    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining("team_season.season_id = $2"),
      [8, 20262027],
    );
  });
});

describe("getTeamSeasonProfile", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("loads profile identity and totals without roster queries", async () => {
    queryMock.mockResolvedValueOnce([
      {
        team_id: 6,
        nhl_team_id: 26,
        franchise_id: 14,
        abbreviation: "LAK",
        team_name: "Los Angeles Kings",
        season_id: 20252026,
        game_type: 2,
        games_played: 82,
        wins: 42,
        losses: 30,
        regulation_wins: 36,
        overtime_wins: 4,
        shootout_wins: 2,
        regulation_losses: 25,
        overtime_losses: 5,
        shootout_losses: 0,
        standings_points: 89,
        goals_for: 240,
        goals_against: 220,
        shots_for: 2400,
        shots_against: 2300,
      },
    ]);

    await expect(getTeamSeasonProfile(26, 20252026)).resolves.toMatchObject({
      team: { nhlTeamId: 26, abbreviation: "LAK" },
      regularSeason: { gamesPlayed: 82 },
      skaters: [],
      goalies: [],
    });
    expect(queryMock).toHaveBeenCalledOnce();
    expect(queryMock.mock.calls[0]?.[0]).not.toContain(
      "official_skater_season_stats",
    );
    expect(queryMock.mock.calls[0]?.[0]).not.toContain(
      "official_goalie_season_stats",
    );
  });
});
