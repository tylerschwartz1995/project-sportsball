import { expect, it } from "vitest";
import { matchesDirectory } from "./tab-intent";

const directory = { seasonId: 20252026, latest: true, phase: "regular", page: null } as const;

it("matches only the requested season, phase and browse view", () => {
  const matches = (query: string) => matchesDirectory(directory, new URLSearchParams(query));
  expect(matches("")).toBe(true);
  expect(matches("season=20252026&phase=regular")).toBe(true);
  expect(matches("season=20242025")).toBe(false);
  expect(matches("phase=playoffs")).toBe(false);
  expect(matches("view=basic")).toBe(false);
  expect(matchesDirectory({ ...directory, latest: false }, new URLSearchParams())).toBe(false);
  expect(matchesDirectory({ ...directory, phase: "playoffs" }, new URLSearchParams("phase=playoffs"))).toBe(true);
});
