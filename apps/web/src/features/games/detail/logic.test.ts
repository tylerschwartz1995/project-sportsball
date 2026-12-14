import { expect, it } from "vitest";
import { matchupColorsClash } from "./logic";

it.each([
  ["DET", "NJD"],
  ["BUF", "STL"],
  ["BOS", "PIT"],
  ["SJS", "SEA"],
  ["ANA", "PHI"],
])("uses the visiting alternate for similar %s and %s accents", (a, b) => {
  expect(matchupColorsClash(a, b)).toBe(true);
  expect(matchupColorsClash(b, a)).toBe(true);
});

it("keeps distinct primary colours and historical fallbacks", () => {
  expect(matchupColorsClash("SJS", "MTL")).toBe(false);
  expect(matchupColorsClash("DET", "TOR")).toBe(false);
  expect(matchupColorsClash("ATL", "NJD")).toBe(false);
});
