import { getMatchup } from "@/data/matchup";
import { searchDirectory } from "@/data/player-search";
import { getPlayerCareer } from "@/data/player-career";
import { afterAll, describe, expect, it } from "vitest";

import { getMoneyPuckGameAnalytics } from "@/data/advanced-game";
import { closeDatabasePool } from "@/data/database";
import { getPlayerGameLog, getTeamGameLog } from "@/data/game-logs";
import {
  getGameSummary,
  getGameBoxScore,
  getGamesByDate,
  getGameSlate,
  getGameCalendar,
} from "@/data/games";
import {
  getPlayerDetail, listDirectoryPlayers, listGoalieDirectoryPage,
  listPlayersBySeason, listSkaterDirectoryPage,
} from "@/data/players";
import { sortDirectoryPlayers } from "@/features/players/directory/logic";
import { paginate } from "@/lib/directory";
import { packDirectory, unpackDirectory } from "@/lib/player-directory-data";
import { goalieSortOptions, skaterSortOptions } from "@/lib/player-sort-options";
import { getGamePlayByPlay } from "@/data/play-by-play";
import { listSeasons } from "@/data/seasons";
import { getStandings } from "@/data/standings";
import { getTeamSeasonDetail, listTeamsBySeason } from "@/data/teams";

const databaseTestsEnabled =
  process.env.SPORTSBALL_RUN_WEB_DATABASE_TESTS === "1";

describe.skipIf(!databaseTestsEnabled)("web database queries", () => {
  it("matches the paged SQL rankings across columns, ties and the page boundary", async () => {
    for (const category of ["skaters", "goalies"] as const) {
      const filters = { seasonId: 20252026, gameType: 2, category, position: "", query: "" } as const;
      const players = await listDirectoryPlayers(filters);
      const rows = unpackDirectory(packDirectory(players));
      expect(rows).toEqual(players);
      expect(rows.length).toBeGreaterThan(50);
      const options = category === "skaters" ? skaterSortOptions : goalieSortOptions;
      for (const { value: sort } of options) {
        for (const direction of ["asc", "desc"] as const) {
          const params = {
            ...filters, sort, direction, requestedPage: 1, pageSize: 100,
            minGames: 0, country: "", region: "", city: "",
          };
          const expected = category === "skaters"
            ? await listSkaterDirectoryPage({ ...params, minGoals: 0, minAssists: 0, minPoints: 0 })
            : await listGoalieDirectoryPage({ ...params, minWins: 0, minSavePercentage: 0 });
          const sorted = sortDirectoryPlayers(rows, sort, direction);
          const firstTwoPages = [1, 2].flatMap(page => paginate(sorted, page, 50).items);
          expect(firstTwoPages.map(row => row.nhlPlayerId), [category, sort, direction].join(" "))
            .toEqual(expected.items.map(row => row.nhlPlayerId));
          expect(sorted).toHaveLength(expected.totalItems);
        }
      }
    }
  });

  it("cuts off preview results before puck drop and suppresses full-season feeds", async () => {
    const game = await getGameSummary(2025020495);
    const { away, meetings } = await getMatchup(game!);
    expect(meetings.slice(0, 3).map(r => [r.game, r.aGoals, r.bGoals])).toEqual([
      [2025020197, 4, 1], [2024020598, 3, 2], [2024020137, 2, 6],
    ]);
    expect(meetings).toHaveLength(10);
    expect(away.recent.map(r => r.game)).toEqual([2025020482, 2025020470, 2025020460, 2025020440, 2025020424]);
    expect(away.gf).toBeCloseTo(113 / 31);
    expect(away.ga).toBeCloseTo(103 / 31);
    expect(away).toMatchObject({ rest: 1, pp: null, pk: null, division: null });
  });

  it("starts a playoff series without regular-season results", async () => {
    const game = await getGameSummary(2025030111);
    const preview = await getMatchup(game!);
    expect(preview.meetings.every(r => r.game < game!.nhlGameId && String(r.game).slice(4, 6) === "03")).toBe(true);
    for (const side of [preview.away, preview.home]) {
      expect(side).toMatchObject({ recent: [], points: null, gf: null, ga: null, xg: null, rest: null });
    }
  });

  it("finds historical players independently of season and treats wildcard input literally", async () => {
    expect((await searchDirectory("wayne gretzky")).players).toContainEqual({
      id: 8447400,
      name: "Wayne Gretzky",
      position: "C",
    });
    expect((await searchDirectory("%_")).players).toEqual([]);
    expect((await searchDirectory("w")).players).toEqual([]);
  });
  afterAll(async () => {
    await closeDatabasePool();
  });

  it("preserves full historical careers and excludes goalie non-appearances", async () => {
    const career = await getPlayerCareer(8447400);
    const regular = career.filter((row) => row.gameType === 2);
    expect(regular).toHaveLength(20);
    expect(regular.reduce((sum, row) => sum + (row.points ?? 0), 0)).toBe(2857);
    expect(
      career
        .filter((row) => row.gameType === 3)
        .reduce((sum, row) => sum + (row.points ?? 0), 0),
    ).toBe(382);
    expect(
      new Set(
        career.map((row) => `${row.kind}-${row.seasonId}-${row.gameType}`),
      ).size,
    ).toBe(career.length);
    const log = await getPlayerGameLog(8475883, 20252026);
    expect(log?.goalieGames.length).toBeGreaterThan(0);
    expect(
      log?.goalieGames.every(
        (game) =>
          (game.timeOnIceSeconds ?? 0) > 0 ||
          (game.shotsAgainst ?? 0) > 0 ||
          Boolean(game.decision),
      ),
    ).toBe(true);
    expect(
      log?.goalieGames.some((game) => game.gameDate === "2026-04-13"),
    ).toBe(false);
  });

  it("loads the historical season index, standings, and stored results as new seasons arrive", async () => {
    const seasons = await listSeasons();

    const historicalSeasons = seasons.filter((season) => season.id <= 20252026);
    expect(historicalSeasons).toHaveLength(21);
    expect(seasons.map((season) => season.id)).toEqual(
      seasons.map((season) => season.id).sort((a, b) => b - a),
    );
    expect(historicalSeasons[0]).toEqual({
      id: 20252026,
      startYear: 2025,
      endYear: 2026,
      label: "2025–26",
    });

    const standings = await getStandings(historicalSeasons[0].id);
    expect(standings).toHaveLength(32);
    expect(standings[0].lastTen).toBeTruthy();
    const recent = standings[0].lastTen!;
    expect(recent.wins + recent.losses + recent.overtimeLosses).toBe(10);
    expect(standings[0].streak?.length).toBeGreaterThan(0);
    expect(standings[0].leagueRank).toBe(1);
    expect(standings.every((team) => team.seasonId === historicalSeasons[0].id)).toBe(
      true,
    );

    const { gameDates } = await getGameCalendar(historicalSeasons[0].id);
    expect(gameDates[0]).toEqual({
      date: "2026-06-14",
      gameCount: 1,
      hasResults: true,
    });

    const games = await getGamesByDate(historicalSeasons[0].id, gameDates[0].date);
    const slate = await getGameSlate(historicalSeasons[0].id, gameDates[0].date);
    expect(slate.gameDates).toEqual(gameDates);
    expect(slate.games.filter(game => game.gameDate === gameDates[0].date)).toEqual(games);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      nhlGameId: 2025030416,
      gameType: 3,
      gameDate: "2026-06-14",
      awayTeam: {
        abbreviation: "CAR",
        record: expect.objectContaining({ wins: expect.any(Number) }),
        score: 3,
      },
      homeTeam: {
        abbreviation: "VGK",
        record: expect.objectContaining({ losses: expect.any(Number) }),
        score: 0,
      },
    });

    const boxScore = await getGameBoxScore(games[0].nhlGameId);
    expect(boxScore).toMatchObject({
      nhlGameId: 2025030416,
      awayTeam: {
        abbreviation: "CAR",
        score: 3,
      },
      homeTeam: {
        abbreviation: "VGK",
        score: 0,
      },
    });
    expect(boxScore?.awayTeam.skaters).toHaveLength(18);
    expect(boxScore?.homeTeam.skaters).toHaveLength(18);
    expect(boxScore?.awayTeam.goalies).toHaveLength(2);
    expect(boxScore?.homeTeam.goalies).toHaveLength(2);
    expect(boxScore?.awayTeam.record).toEqual(games[0].awayTeam.record);
    expect(boxScore?.homeTeam.record).toEqual(games[0].homeTeam.record);

    const playByPlay = await getGamePlayByPlay(games[0].nhlGameId);
    expect(playByPlay.events.length).toBeGreaterThan(300);
    expect(
      playByPlay.events.filter((event) => event.typeDescription === "goal"),
    ).toHaveLength(3);
    expect(
      playByPlay.events.find((event) => event.typeDescription === "goal")
        ?.players,
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ role: "scorer" })]),
    );

    const teams = await listTeamsBySeason(historicalSeasons[0].id);
    expect(teams).toHaveLength(32);
    expect(teams[0].team.name).toBe("Colorado Avalanche");

    const team = await getTeamSeasonDetail(12, historicalSeasons[0].id);
    expect(team).toMatchObject({
      team: {
        abbreviation: "CAR",
        name: "Carolina Hurricanes",
      },
      regularSeason: {
        gamesPlayed: 82,
        standingsPoints: 113,
      },
    });
    expect(team?.skaters.length).toBeGreaterThan(20);
    expect(team?.goalies.length).toBeGreaterThan(1);

    const players = await listPlayersBySeason(historicalSeasons[0].id);
    expect(players.skaters).toHaveLength(940);
    expect(players.goalies).toHaveLength(98);
    expect(players.skaters[0]).toMatchObject({
      nhlPlayerId: 8478402,
      name: "Connor McDavid",
      points: 138,
      teams: [
        {
          nhlTeamId: 22,
          abbreviation: "EDM",
          name: "Edmonton Oilers",
        },
      ],
    });

    const player = await getPlayerDetail(8478402);
    expect(player?.profile.name).toBe("Connor McDavid");
    expect(player?.skaterSeasons.length).toBeGreaterThan(10);

    const teamGameLog = await getTeamGameLog(12, historicalSeasons[0].id);
    expect(teamGameLog?.games.length).toBeGreaterThan(82);
    expect(teamGameLog?.games[0]?.opponent.name).toBeTruthy();
    expect(
      teamGameLog?.games.some(
        (game) => game.fiveOnFiveXGoalsPercentage !== null,
      ),
    ).toBe(true);

    const playerGameLog = await getPlayerGameLog(8478402, historicalSeasons[0].id);
    expect(playerGameLog?.profile.name).toBe("Connor McDavid");
    expect(playerGameLog?.skaterGames.length).toBeGreaterThan(70);
    expect(
      playerGameLog?.skaterGames.some((game) => game.gameScore !== null),
    ).toBe(true);

  });

  it("loads a complete regular-season MoneyPuck game package", async () => {
    const advanced = await getMoneyPuckGameAnalytics(2025021312);

    expect(advanced).toMatchObject({
      game: {
        nhlGameId: 2025021312,
        seasonId: 20252026,
      },
    });
    expect(advanced?.teamSituations).toHaveLength(10);
    expect(advanced?.skaterSituations).toHaveLength(180);
    expect(advanced?.goalieSituations).toHaveLength(10);
    expect(advanced?.shots).toHaveLength(86);
    expect(advanced?.forwardLines).toHaveLength(34);
    expect(advanced?.defensivePairings).toHaveLength(21);
    expect(typeof advanced?.shots[0]?.sourceShotId).toBe("string");
    expect(() => JSON.stringify(advanced)).not.toThrow();
  });

  it("keeps playoff coverage boundaries explicit", async () => {
    const advanced = await getMoneyPuckGameAnalytics(2025030416);

    expect(advanced?.game.gameType).toBe(3);
    expect(advanced?.teamSituations).toHaveLength(10);
    expect(advanced?.shots).toHaveLength(73);
    expect(advanced?.skaterSituations).toHaveLength(0);
    expect(advanced?.goalieSituations).toHaveLength(0);
    expect(advanced?.forwardLines).toHaveLength(0);
    expect(advanced?.defensivePairings).toHaveLength(0);
  });
});
