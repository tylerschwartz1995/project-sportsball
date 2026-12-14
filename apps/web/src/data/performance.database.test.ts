import { afterAll, describe, expect, it } from "vitest";
import { closeDatabasePool } from "./database";
import { getTeamSeasonDetail, listTeamRecords, listTeamsBySeason } from "./teams";
import { getGameSummary, getTeamSchedule } from "./games";
import { getMoneyPuckGameAnalytics } from "./advanced-game";

describe.skipIf(process.env.SPORTSBALL_RUN_WEB_DATABASE_TESTS !== "1")("performance query semantics", () => {
  afterAll(closeDatabasePool);

  it("matches season records and full single-team totals across both phases", async () => {
    for (const phase of [2, 3]) {
      const teams = await listTeamsBySeason(20252026, phase);
      const records = await listTeamRecords(20252026, phase);
      const visible = ({ team, stats }: typeof teams[number]) => [
        team, stats.wins, stats.losses, stats.regulationLosses, stats.overtimeLosses, stats.shootoutLosses,
      ];
      expect(records.map(visible)).toEqual(teams.map(visible));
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

  it("loads only the selected game analytics while retaining tab availability", async () => {
    const all = await getMoneyPuckGameAnalytics(2025020003);
    const shots = await getMoneyPuckGameAnalytics(2025020003, "shots");
    expect(shots?.shots).toEqual(all?.shots);
    expect(shots?.teamSituations).toEqual([]);
    expect(shots?.skaterSituations).toEqual([]);
    expect(shots?.availableViews?.teams).toBe(Boolean(all?.teamSituations.length));
  });
});
