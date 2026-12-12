import { describe, expect, it } from "vitest";
import type { StandingsEntry } from "@/contracts/standings";
import { buildGroups, positionCode, sortStandings } from "./logic";

function field() {
  return ["Eastern", "Western"].flatMap((conferenceName) =>
    ["A", "B"].flatMap((divisionName, index) =>
      [1, 2, 3, 4, 5].map(
        (divisionRank) =>
          ({
            conferenceName,
            divisionName,
            divisionRank,
            gamesPlayed: 12,
            wildcardRank:
              divisionRank <= 3 ? 0 : (divisionRank - 4) * 2 + index + 1,
          }) as StandingsEntry,
      ),
    ),
  );
}

describe("standings", () => {
  it("uses published ranks within each conference and excludes division seeds", () => {
    const teams = field();
    const groups = buildGroups(teams, "wildcard");
    expect(groups.map((group) => group.label)).toEqual([
      "Eastern Conference",
      "Western Conference",
    ]);
    for (const group of groups) {
      expect(group.standings.map((team) => team.wildcardRank)).toEqual([
        1, 2, 3, 4,
      ]);
      expect(group.standings.map((team) => positionCode(team, true))).toEqual([
        "WC",
        "WC",
        null,
        null,
      ]);
    }
    expect(positionCode(teams[0], true)).toBe("D");
    expect(positionCode(teams[0], false)).toBeNull();
    expect(positionCode({ ...teams[0], clinchIndicator: "x" }, true)).toBe("x");
  });

  it("omits unsupported or inconsistent races and conferences", () => {
    const teams = field();
    expect(
      buildGroups(
        teams.map((team) => ({ ...team, wildcardRank: 0 })),
        "wildcard",
      ),
    ).toEqual([]);
    teams[3].wildcardRank = 2;
    expect(buildGroups(teams, "wildcard")).toEqual([]);
    teams[0].conferenceName = null;
    expect(buildGroups(teams, "conference")).toEqual([]);
    expect(buildGroups(teams, "division")).toHaveLength(2);
  });

  it("sorts by point rate and streak length with missing results last", () => {
    const [a, b, c] = field();
    a.lastTen = { wins: 2, losses: 0, overtimeLosses: 0 };
    b.lastTen = { wins: 6, losses: 3, overtimeLosses: 1 };
    a.streak = { result: "W", length: 2 };
    b.streak = { result: "L", length: 3 };
    expect(sortStandings([c, b, a], "lastTen", "desc", "division")).toEqual([
      a,
      b,
      c,
    ]);
    expect(sortStandings([c, b, a], "streak", "asc", "division")).toEqual([
      a,
      b,
      c,
    ]);
  });
});
