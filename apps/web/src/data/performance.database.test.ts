import { afterAll, describe, expect, it } from "vitest";
import { closeDatabasePool } from "./database";
import { getTeamSeasonDetail, listTeamRecords, listTeamsBySeason } from "./teams";
import { getGamePlayByPlay } from "./play-by-play";
import { buildGameFlow } from "@/lib/game-flow";
import { getGameBoxScore, getGameHeader, getGameSummary, getGameTeamTotals, getTeamSchedule } from "./games";
import { eligibleLeaders, listAdvancedGoalieLeaders, listAdvancedSkaterLeaders } from "./advanced-leaderboard";
import { getMoneyPuckGameAnalytics } from "./advanced-game";
import { getPlayerDetail, getPlayerProfile } from "./players";
import { getPlayerCareer } from "./player-career";
import { getStandingsSnapshot } from "./standings";

describe.skipIf(process.env.SPORTSBALL_RUN_WEB_DATABASE_TESTS !== "1")("performance query semantics", () => {
  afterAll(closeDatabasePool);

  it("compares the whole regular-season directory before reusing standings", async () => {
    for (const season of [20232024, 20252026]) {
      const { standings, matchesDirectory } = await getStandingsSnapshot(season);
      const records = await listTeamRecords(season, 2);
      const byTeam = new Map(records.map(row => [row.team.nhlTeamId, row]));
      expect(matchesDirectory).toBe(standings.length > 0 && standings.length === records.length &&
        standings.every(row => {
          const item = byTeam.get(row.nhlTeamId);
          return item?.team.name === row.teamName && item.team.abbreviation === row.teamAbbreviation &&
            item.stats.wins === row.wins && item.stats.regulationLosses === row.losses &&
            item.stats.overtimeLosses + item.stats.shootoutLosses === row.overtimeLosses;
        }));
    }
  });

  it("returns complete skater, goalie and archived careers with the profile", async () => {
    for (const id of [8478402, 8475883, 8447400]) {
      const result = await getPlayerProfile(id);
      expect(result?.detail).toEqual(await getPlayerDetail(id));
      expect(result?.career).toEqual(await getPlayerCareer(id));
    }
  });

  it("matches season records and full single-team totals across both phases", async () => {
    const { standings } = await getStandingsSnapshot(20252026);
    for (const phase of [2, 3]) {
      const teams = await listTeamsBySeason(20252026, phase);
      const records = await listTeamRecords(20252026, phase);
      const visible = ({ team, stats }: typeof teams[number]) => [
        team, stats.wins, stats.losses, stats.regulationLosses, stats.overtimeLosses, stats.shootoutLosses,
      ];
      expect(records.map(visible)).toEqual(teams.map(visible));
      for (const row of records) {
        const official = standings.find(item => item.teamId === row.team.id);
        expect(row.division).toBe(official?.divisionName ?? official?.conferenceName ?? "Other teams");
        expect(row.conference).toBe(official?.conferenceName ?? null);
      }
      for (const row of [teams[0], teams.at(-1)!]) {
        const detail = await getTeamSeasonDetail(row.team.nhlTeamId, 20252026, phase);
        expect(row.stats).toEqual(phase === 2 ? detail?.regularSeason : detail?.playoffs);
        const overview = await getTeamSeasonDetail(row.team.nhlTeamId, 20252026, phase, "overview");
        expect(overview?.skaters.map(p => p.nhlPlayerId)).toEqual(
          detail?.skaters.slice(0, 5).map(p => p.nhlPlayerId),
        );
      }
    }
  });

  it("keeps cumulative schedule records identical to individual game reads", async () => {
    for (const phase of [2, 3]) {
      const schedule = await getTeamSchedule(26, 20252026, phase);
      for (const game of [schedule[0], schedule[Math.floor(schedule.length / 2)], schedule.at(-1)].filter(Boolean)) {
        expect(await getGameSummary(game!.nhlGameId)).toEqual(game);
      }
    }
  });

  it("preserves scoring periods, goal credits and Game Flow with bounded reads", async () => {
    for (const id of [2025020003, 2025030416]) {
      const header = await getGameHeader(id);
      expect(header?.game).toEqual(await getGameSummary(id));
      expect(header?.availability.scoring).toBe(true);
      const game = header!.game;
      const { events } = await getGamePlayByPlay(id);
      const { events: scoring } = await getGamePlayByPlay(id, "scoring");
      const goals = events.filter(e => e.typeDescription === "goal");
      const periods = new Set(events.map(e => e.periodNumber));
      expect(new Set(scoring.map(e => e.periodNumber))).toEqual(periods);
      expect(scoring.length).toBeLessThanOrEqual(goals.length + periods.size);
      expect(scoring.filter(e => e.typeDescription === "goal")).toEqual(
        goals.map(e => ({ ...e, players: e.players.filter(p =>
          ["scorer", "primary_assist", "secondary_assist"].includes(p.role)) })),
      );
      const shots = (await getMoneyPuckGameAnalytics(game, "shots"))!.shots;
      const flow = (source: typeof events) => buildGameFlow({
        shots, events: source, awayTeam: game.awayTeam, homeTeam: game.homeTeam,
      });
      expect(flow(scoring)).toEqual(flow(events));
      const faceoffs = events.filter(e => e.typeDescription === "faceoff" && e.ownerTeam);
      const box = (await getGameBoxScore(game))!;
      expect(await getGameTeamTotals(id)).toEqual([box.awayTeam, box.homeTeam].map(team => ({
        hits: team.skaters.reduce((sum, row) => sum + row.hits, 0),
        blockedShots: team.skaters.reduce((sum, row) => sum + row.blockedShots, 0),
        penaltyMinutes: team.skaters.reduce((sum, row) => sum + row.penaltyMinutes, 0),
        saves: team.goalies.reduce((sum, row) => sum + row.saves, 0),
        totalFaceoffs: faceoffs.length,
        faceoffsWon: faceoffs.filter(e => e.ownerTeam!.nhlTeamId === team.nhlTeamId).length,
      })));
    }
  });

  it("matches filtered SQL when reusing the complete player ranking", async () => {
    const skaters = await listAdvancedSkaterLeaders(20252026, "5on5", 0, "season");
    expect(skaters.length).toBeGreaterThan(200);
    for (const position of ["", "F", "D", "L", "R"]) {
      expect(eligibleLeaders(skaters, 18_000, position)).toEqual(
        await listAdvancedSkaterLeaders(20252026, "5on5", 18_000, 200, { position }),
      );
    }
    const goalies = await listAdvancedGoalieLeaders(20252026, "all", 0, "season");
    expect(eligibleLeaders(goalies, 30_000)).toEqual(
      await listAdvancedGoalieLeaders(20252026, "all", 30_000),
    );
  });

  it("loads only the selected game analytics while retaining tab availability", async () => {
    const all = await getMoneyPuckGameAnalytics(2025020003);
    const shots = await getMoneyPuckGameAnalytics(2025020003, "shots");
    expect(shots?.shots).toEqual(all?.shots);
    expect(shots?.teamSituations).toEqual([]);
    expect(shots?.skaterSituations).toEqual([]);
    expect(shots?.availableViews?.teams).toBe(Boolean(all?.teamSituations.length));
  });
});
