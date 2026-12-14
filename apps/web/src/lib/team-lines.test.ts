import { expect, it } from "vitest";
import { teamLinePage, type TeamLine } from "./team-lines";

const rows: TeamLine[] = Array.from({ length: 121 }, (_, i) => ({
  unitKey: String(i), players: [{ name: String(i), nhlPlayerId: i }],
  gamesPlayed: i, iceTimeSeconds: i * 60, goalsFor: 120 - i, goalsAgainst: i,
  expectedGoalsPercentage: i === 0 ? null : (i - 1) / 120,
  corsiPercentage: null,
  highDangerExpectedGoalsFor: i, highDangerExpectedGoalsAgainst: 120 - i,
}));

it("filters and orders the complete line sample before taking fifty rows", () => {
  const page = teamLinePage(rows, 10, new URLSearchParams("lineSort=goalsFor&linePage=2"));
  expect(page).toMatchObject({ totalItems: 111, totalPages: 3, firstItem: 51, lastItem: 100 });
  expect(page.items[0].unitKey).toBe("60");
  expect(teamLinePage(rows, 10, new URLSearchParams("lineSort=goalsFor")).items[0].unitKey).toBe("10");
  expect(teamLinePage(rows, 0, new URLSearchParams("lineSort=hdXg")).items[0].unitKey).toBe("120");
  expect(rows[0].unitKey).toBe("0");
});

it("clamps stale pages, keeps zeroes, sorts missing metrics last and falls back safely", () => {
  for (const dir of ["asc", "desc"]) {
    const page = teamLinePage(rows, 0, new URLSearchParams(`lineSort=xg&lineDirection=${dir}&linePage=99`));
    expect(page.currentPage).toBe(3);
    expect(page.items.at(-1)?.unitKey).toBe("0");
  }
  expect(teamLinePage(rows, 0, new URLSearchParams("lineSort=xg&lineDirection=asc")).items[0].unitKey).toBe("1");
  expect(teamLinePage(rows, 200, new URLSearchParams("lineSort=no&linePage=-1"))).toMatchObject({
    sort: "iceTime", totalItems: 0, currentPage: 1, totalPages: 1,
  });
});
