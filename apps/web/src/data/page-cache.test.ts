import { describe, expect, it, vi } from "vitest";

const unstableCacheMock = vi.hoisted(() =>
  vi.fn((loader: unknown) => loader),
);

vi.mock("next/cache", () => ({ unstable_cache: unstableCacheMock }));
vi.mock("@/data/seasons", () => ({
  listSeasons: vi.fn(),
  listScheduleSeasons: vi.fn(),
}));
vi.mock("@/data/standings", () => ({
  getStandings: vi.fn(),
}));
vi.mock("@/data/game-logs", () => ({ getTeamGameLog: vi.fn() }));
vi.mock("@/data/games", () => ({ listTeamScheduleSeasonIds: vi.fn() }));
vi.mock("@/data/teams", () => ({
  getTeamIdentityForSeason: vi.fn(),
  getTeamSeasonDetail: vi.fn(),
  getTeamSeasonProfile: vi.fn(),
  listTeamSeasonIds: vi.fn(),
  listTeamsBySeason: vi.fn(),
  listTeamRecords: vi.fn(),
}));

await import("@/data/page-cache");

describe("page cache policy", () => {
  it("uses long-lived reference data and short-lived active data", () => {
    const source = process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS === "1" ? "fixture" : "app";
    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      ["page-seasons-v1", "envelope-v3", source],
      { revalidate: 3_600, tags: ["ingestion", "seasons"] },
    );
    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      ["page-schedule-seasons-v1", "envelope-v3", source],
      { revalidate: 3_600, tags: ["ingestion", "seasons"] },
    );
    for (const key of [
      "page-standings-v3",
      "page-teams-by-season-v3",
      "page-team-season-ids-v1",
      "page-team-schedule-season-ids-v1",
      "page-team-records-v1",
      "page-team-season-profile-v3",
      "page-team-season-detail-v4",
      "page-team-identity-v1",
      "page-team-game-log-v2",
    ]) {
      expect(unstableCacheMock).toHaveBeenCalledWith(
        expect.any(Function),
        [key, "envelope-v3", source],
        expect.objectContaining({ revalidate: 300, tags: expect.arrayContaining(["ingestion"]) }),
      );
      if (!key.includes("season-ids")) {
        expect(unstableCacheMock).toHaveBeenCalledWith(
          expect.any(Function),
          [key + "-archive", "envelope-v3", source],
          expect.objectContaining({ revalidate: 86_400, tags: expect.arrayContaining(["ingestion"]) }),
        );
      }
    }
  });
});
