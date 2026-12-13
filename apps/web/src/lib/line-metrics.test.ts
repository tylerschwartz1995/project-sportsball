import { expect, it } from "vitest";
import { highDangerShare } from "./line-metrics";

it.each([
  [3, 1, 0.75], [0, 4, 0], [4, 0, 1], [0, 0, null], [null, 2, null], [1, null, null],
])("calculates high-danger share from %s for and %s against", (created, allowed, expected) => {
  expect(highDangerShare({
    highDangerExpectedGoalsFor: created,
    highDangerExpectedGoalsAgainst: allowed,
  })).toBe(expected);
});
