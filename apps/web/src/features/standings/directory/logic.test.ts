import { describe, expect, it } from "vitest";
import type { StandingsEntry } from "@/contracts/standings";
import { buildGroups, positionCode, rankForView, sortStandings, standingsSections } from "./logic";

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
            points: 10,
            wins: divisionRank,
            wildcardRank:
              divisionRank <= 3 ? 0 : (divisionRank - 4) * 2 + index + 1,
          }) as StandingsEntry,
      ),
    ),
  );
}

describe("standings", () => {
  it("shows both division leaders and the remaining wild-card field once per conference", () => {
    const teams = field();
    const groups = buildGroups(teams, "wildcard");
    expect(groups.map((group) => group.label)).toEqual([
      "Eastern Conference",
      "Western Conference",
    ]);
    for (const group of groups) {
      const sections = standingsSections(group.standings, "wildcard", "points", "desc");
      expect(sections.map(section => section.label)).toEqual(["A Division", "B Division", "Wild Card"]);
      expect(new Set(sections.flatMap(section => section.standings))).toEqual(new Set(group.standings));
      expect(group.standings).toHaveLength(10);
      for (const division of sections.slice(0, 2)) {
        expect(division.standings.map(team => rankForView(team, "wildcard"))).toEqual([1, 2, 3]);
      }
      const race = sections[2].standings;
      expect(race.map((team) => team.wildcardRank)).toEqual([
        1, 2, 3, 4,
      ]);
      expect(race.map((team) => positionCode(team, true))).toEqual([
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

  it("sorts inside each section without reseeding teams", () => {
    const [east] = buildGroups(field(), "wildcard");
    const sections = standingsSections(east.standings, "wildcard", "wins", "desc");
    expect(sections.map(section => section.standings.map(team => rankForView(team, "wildcard"))))
      .toEqual([[3, 2, 1], [3, 2, 1], [3, 4, 1, 2]]);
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
