import { describe, expect, it } from "vitest";
import type { DirectoryGoalie, DirectoryPlayer, DirectorySkater } from "@/contracts/player";
import { paginate } from "@/lib/directory";
import { packDirectory, unpackDirectory } from "@/lib/player-directory-data";
import { directorySort, sortDirectoryPlayers } from "./logic";

const skater: DirectorySkater = {
  kind: "skater", nhlPlayerId: 1, name: "A", position: "C", teams: [],
  gamesPlayed: 5, goals: 1, assists: 2, points: 3, plusMinus: 0,
  penaltyMinutes: 0, shotsOnGoal: 10, powerPlayPoints: null, hits: 0,
};
const goalie: DirectoryGoalie = {
  kind: "goalie", nhlPlayerId: 1, name: "A", position: "G", teams: [],
  gamesPlayed: 5, wins: 2, losses: 2, overtimeLosses: 1, goalsAgainst: 10,
  saves: 90, savePercentage: 0.9, shutouts: null, timeOnIceSeconds: 18000,
};
const ids = (rows: DirectoryPlayer[]) => rows.map(row => row.nhlPlayerId);

describe("basic player rankings", () => {
  it("falls back to the right category's sort and accepts goalie-only URL sorts", () => {
    expect(directorySort("skaters", "saves")).toBe("points");
    expect(directorySort("goalies", "points")).toBe("savePercentage");
    expect(directorySort("goalies", "saves")).toBe("saves");
    expect(directorySort("skaters", "constructor")).toBe("points");
  });

  it("respects database name order including accents and keeps identical names in ID order", () => {
    const rows = [skater, { ...skater, nhlPlayerId: 2 }, { ...skater, nhlPlayerId: 3, name: "É" },
      { ...skater, nhlPlayerId: 4, name: "Z", goals: 2, assists: 1 }];
    expect(ids(sortDirectoryPlayers(rows, "name", "desc"))).toEqual([4, 3, 1, 2]);
    expect(ids(sortDirectoryPlayers(rows, "points", "desc"))).toEqual([4, 1, 2, 3]);
    expect(ids(sortDirectoryPlayers(rows, "points", "asc"))).toEqual([3, 1, 2, 4]);
    expect(ids(rows)).toEqual([1, 2, 3, 4]);
  });

  it("uses full precision, keeps missing values last and distinguishes zero", () => {
    const rows = [
      { ...goalie, timeOnIceSeconds: 0 },
      { ...goalie, nhlPlayerId: 2, shutouts: 0 },
      { ...goalie, nhlPlayerId: 3, timeOnIceSeconds: 18001, shutouts: 1 },
    ];
    expect(ids(sortDirectoryPlayers(rows, "goalsAgainstAverage", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortDirectoryPlayers(rows, "goalsAgainstAverage", "desc"))).toEqual([2, 3, 1]);
    expect(ids(sortDirectoryPlayers(rows, "shutouts", "asc"))).toEqual([2, 3, 1]);
    expect(ids(sortDirectoryPlayers(rows, "shutouts", "desc"))).toEqual([3, 2, 1]);
  });

  it("preserves traded players and sorts all matching rows before taking 50", () => {
    const teams = [
      { nhlTeamId: 1, name: "First", abbreviation: "ONE" },
      { nhlTeamId: 2, name: "Second", abbreviation: "TWO" },
    ];
    const rows = Array.from({ length: 200 }, (_, i) => ({
      ...skater, nhlPlayerId: i + 1, name: String(i).padStart(3, "0"), hits: i,
      teams: i === 199 ? teams : teams.slice(1),
    }));
    const packed = packDirectory(rows);
    expect(typeof packed).toBe("string");
    const unpacked = unpackDirectory(packed);
    expect(unpacked).toEqual(rows);
    const ranked = sortDirectoryPlayers(unpacked, "hits", "desc");
    expect(paginate(ranked, 1, 50).items[0]).toEqual(rows[199]);
    expect(paginate(ranked, 2, 50).items[0]).toEqual(rows[149]);
    expect(paginate(ranked, 999, 50).currentPage).toBe(4);
  });
});
