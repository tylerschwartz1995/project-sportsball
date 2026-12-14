import { getPlayerDetail, getPlayerProfile, listDirectoryPlayers, listGoalieDirectoryPage, listPlayerLeaders, listSkaterDirectoryPage } from "@/data/players";
import { getMoneyPuckGameAnalytics } from "@/data/advanced-game";
import { closeDatabasePool } from "@/data/database";
import { getServiceHealth } from "@/data/health";
import { getGameBoxScore, getGameCalendar, getGameHeader, getGameSlate, getGamesByDate, getGameTeamTotals } from "@/data/games";
import { getGamePlayByPlay } from "@/data/play-by-play";
import { getPlayerCareer } from "@/data/player-career";
import { searchDirectory } from "@/data/player-search";
import { listSeasons } from "@/data/seasons";
import { getTeamIdentityForSeason, getTeamSeasonDetail, listTeamRecords, listTeamSeasons, listTeamsBySeason } from "@/data/teams";
import { afterAll, describe, expect, it } from "vitest";

// A reproducible schema contract suite, independent of the full archive audit.
describe.skipIf(process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS !== "1")("migrated web fixtures", () => {
  afterAll(closeDatabasePool);

  it("searches names and team codes without requiring accents", async () => {
    expect((await searchDirectory("bOs", 20252026)).teams).toMatchObject([{ id: 6, name: "Boston Bruins", season: 20252026 }]);
    expect((await searchDirectory("Mämmoth", null)).teams).toMatchObject([{ name: "Utah Mammoth" }]);
    expect((await searchDirectory("%_", null)).teams).toEqual([]);
    expect((await searchDirectory("Skáter")).players).toHaveLength(2);
  });

  it("keeps leaders separate by phase and leaves missing goalie lists empty", async () => {
    for (const [gameType, total] of [[2, 3], [3, 1]]) {
      const groups = await listPlayerLeaders(20252026, gameType);
      expect(groups.find(group => group.key === "points")?.players).toMatchObject([
        { player_name: "Fixture Skater", total, place: 1 },
      ]);
      expect(groups.find(group => group.key === "wins")?.players).toEqual([]);
    }
  });

  it("reads safe ingestion health against the migrated schema", async () => {
    const health = await getServiceHealth();
    expect(health.database).toBe("ok");
    expect(Array.isArray(health.datasets)).toBe(true);
    expect(JSON.stringify(health)).not.toContain("error_message");
  });

  it("loads only the matching directory type, name, position and phase", async () => {
    const filters = {
      seasonId: 20252026, gameType: 2, category: "skaters", query: "cEnTeR", position: "F",
    } as const;
    const rows = await listDirectoryPlayers(filters);
    expect(rows).toMatchObject([{
      kind: "skater", nhlPlayerId: 8470001, points: 3, teams: [{ abbreviation: "UTA" }],
    }]);
    expect(rows[0]).not.toHaveProperty("birthCountry");
    expect(await listDirectoryPlayers({ ...filters, gameType: 3 })).toMatchObject([{ points: 1 }]);
    expect(await listDirectoryPlayers({ ...filters, category: "goalies", query: "" })).toEqual([]);
    expect(await listDirectoryPlayers({ ...filters, position: "D" })).toEqual([]);
    expect(await listDirectoryPlayers({ ...filters, query: "%_" })).toEqual([]);
  });

  it("clamps stale page numbers in one read, including an empty one-row page", async () => {
    const options = {
      seasonId: 20252026, requestedPage: Number.MAX_SAFE_INTEGER, pageSize: 1,
      sort: "points", direction: "desc", query: "", country: "", region: "", city: "", minGames: 0,
    } as const;
    const skaters = { ...options, position: "F", minGoals: 0, minAssists: 0, minPoints: 0 } as const;
    expect(await listSkaterDirectoryPage(skaters)).toMatchObject({
      currentPage: 1, totalPages: 1, totalItems: 1,
      items: [{ nhlPlayerId: 8470001, points: 3, teams: [{ abbreviation: "UTA" }] }],
    });
    expect(await listSkaterDirectoryPage({ ...skaters, gameType: 3 })).toMatchObject({
      items: [{ nhlPlayerId: 8470001, points: 1 }],
    });
    const empty = { currentPage: 1, totalPages: 1, totalItems: 0, firstItem: 0, lastItem: 0, items: [] };
    expect(await listSkaterDirectoryPage({ ...skaters, query: "absent" })).toEqual(empty);
    expect(await listGoalieDirectoryPage({ ...options, minWins: 0, minSavePercentage: 0 })).toEqual(empty);
  });

  it("distinguishes statistical seasons from future schedule-only seasons", async () => {
    expect((await listSeasons()).map(row => row.id)).toEqual([20252026, 20242025]);
    const current = await getGameCalendar(null);
    expect(current.seasons.map(row => row.id)).toEqual([20262027, 20252026, 20242025]);
    expect(current.gameDates).toEqual([{ date: "2026-10-10", gameCount: 1, hasResults: false }]);
    expect((await getGameCalendar(19001901)).gameDates).toEqual([]);
    expect((await getGameCalendar(20252026)).gameDates).toContainEqual({
      date: "2025-10-10", gameCount: 1, hasResults: true,
    });
    expect(await listTeamSeasons(59)).toMatchObject([
      { season: { id: 20262027 }, hasStats: false, hasSchedule: true },
      { season: { id: 20252026 }, hasStats: true, hasSchedule: true },
      { season: { id: 20242025 }, hasStats: true, hasSchedule: true },
    ]);
    const future = await getGamesByDate(20262027, "2026-10-10");
    expect(await getGameSlate(null, "2026-12-14")).toEqual({ ...current, games: future });
    expect(await getGameSlate(19001901, "2026-12-14")).toMatchObject({ gameDates: [], games: [] });
    expect((await getGameSlate(20252026, "2026-01-01")).games).toEqual([]);
    expect((await getGameSlate(20252026, "2025-10-06")).games)
      .toEqual(await getGamesByDate(20252026, "2025-10-10"));
    expect(future[0].awayTeam.score).toBeNull();
    expect(future[0].homeTeam.score).toBeNull();
  });

  it("preserves historical team names and keeps phases separate", async () => {
    expect(await getTeamIdentityForSeason(59, 20242025)).toMatchObject({ name: "Utah Hockey Club" });
    expect(await getTeamIdentityForSeason(59, 20252026)).toMatchObject({ name: "Utah Mammoth" });
  });

  it("keeps directory records and coverage equal to team details", async () => {
    for (const phase of [2, 3]) {
      const records = await listTeamRecords(20252026, phase);
      const teams = await listTeamsBySeason(20252026, phase);
      expect(teams.length).toBeGreaterThan(0);
      expect(records.map(row => row.team)).toEqual(teams.map(row => row.team));
      for (const { team, stats } of teams) {
        const detail = await getTeamSeasonDetail(team.nhlTeamId, 20252026, phase);
        expect(stats).toEqual(phase === 2 ? detail?.regularSeason : detail?.playoffs);
      }
    }
  });

  it("maps box scores while keeping missing advanced observations unavailable", async () => {
    const game = await getGameBoxScore(2025020001);
    expect(game?.awayTeam.skaters[0]).toMatchObject({ name: "Fixture Skater", points: 3 });
    expect(game?.homeTeam.score).toBe(0);
    const advanced = await getMoneyPuckGameAnalytics(2025020001);
    expect(advanced?.teamSituations).toEqual([]);
    const covered = await getMoneyPuckGameAnalytics(2024020001);
    expect(covered?.teamSituations[0]).toMatchObject({
      team: { name: "Utah Hockey Club" }, expectedGoalsFor: 0, expectedGoalsAgainst: null,
    });
  });

  it("preserves official roster rows and distinguishes missing coverage from a measured zero", async () => {
    const skaters = await getTeamSeasonDetail(59, 20252026, 2, "skaters");
    expect(skaters?.skaters).toMatchObject([{
      nhlPlayerId: 8470001, points: 3, individualExpectedGoals5on5: null, onIceExpectedGoalsPercentage5on5: null,
    }]);
    const goalies = await getTeamSeasonDetail(59, 20252026, 2, "goalies");
    expect(goalies?.goalies).toEqual([]);
    expect((await getGameHeader(2025020001))?.availability).toEqual({
      scoring: false, boxScore: true, advanced: false,
    });
    expect((await getGamePlayByPlay(2025020001, "scoring")).events).toEqual([]);
    expect(await getGameTeamTotals(2025020001)).toMatchObject([
      { hits: 1, blockedShots: 0, saves: null, faceoffsWon: null },
      { hits: null, blockedShots: null, saves: null, faceoffsWon: null },
    ]);
  });

  it("retrieves all-time careers and retains unavailable historical fields", async () => {
    expect((await searchDirectory("historical skater")).players).toContainEqual({ id: 8470002, name: "Historical Skater", position: "L" });
    const history = await getPlayerCareer(8470002);
    expect(history[0]).toMatchObject({ seasonId: 19171918, points: 7 });
    const career = await getPlayerCareer(8470001);
    expect(career.map(row => [row.gameType, row.points]).sort()).toEqual([[2, 3], [3, 1]]);
  });

  it("keeps combined profile reads identical to individual careers and API details", async () => {
    for (const id of [8470001, 8470002]) {
      expect(await getPlayerProfile(id)).toEqual({
        detail: await getPlayerDetail(id), career: await getPlayerCareer(id),
      });
    }
    expect(await getPlayerProfile(9999999)).toBeNull();
  });

});
