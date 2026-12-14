import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getGamesByDate, getGameCalendar } from "@/data/performance-cache";
import { loadGamesPage } from "./loader";

vi.mock("@/data/performance-cache", () => ({
  getGamesByDate: vi.fn(async () => []),
  getGameCalendar: vi.fn(),
}));

const seasons = [{ id: 20262027, label: "2026–27", startYear: 2026, endYear: 2027 }];
const dates = [
  { date: "2026-12-15", gameCount: 3, hasResults: false },
  { date: "2026-12-14", gameCount: 5, hasResults: false },
  { date: "2026-12-13", gameCount: 4, hasResults: true },
];

describe("opening Games", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T14:59:59Z"));
    vi.mocked(getGameCalendar).mockResolvedValue({ seasons, gameDates: dates });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("rolls over at 7 a.m. Pacific with the same cached calendar", async () => {
    const searchParams = Promise.resolve({});
    expect(await loadGamesPage({ searchParams })).toMatchObject({
      today: "2026-12-13",
      selectedDate: "2026-12-13",
    });
    expect(getGamesByDate).toHaveBeenLastCalledWith(20262027, "2026-12-13");

    vi.setSystemTime(new Date("2026-12-14T15:00:00Z"));
    expect(await loadGamesPage({ searchParams })).toMatchObject({
      today: "2026-12-14",
      selectedDate: "2026-12-14",
    });
    expect(getGamesByDate).toHaveBeenLastCalledWith(20262027, "2026-12-14");
  });

  it("preserves a calendar or shared date even before the cutoff", async () => {
    const searchParams = Promise.resolve({ season: "20262027", date: "2026-12-15" });
    expect(await loadGamesPage({ searchParams })).toMatchObject({
      today: "2026-12-13",
      selectedDate: "2026-12-15",
    });
    expect(getGamesByDate).toHaveBeenCalledWith(20262027, "2026-12-15");
  });

  it("shows an off-day instead of jumping to tomorrow's games", async () => {
    vi.setSystemTime(new Date("2026-12-14T16:00:00Z"));
    vi.mocked(getGameCalendar).mockResolvedValue({ seasons, gameDates: [dates[0], dates[2]] });
    const page = await loadGamesPage({ searchParams: Promise.resolve({}) });
    expect(page.selectedDate).toBe("2026-12-14");
    expect(page.visibleGames).toEqual([]);
    expect(getGamesByDate).not.toHaveBeenCalled();
  });

  it("uses the current calendar for an unavailable season without mixing cache keys", async () => {
    vi.mocked(getGameCalendar).mockResolvedValueOnce({ seasons, gameDates: [] });
    const page = await loadGamesPage({ searchParams: Promise.resolve({ season: "19001901" }) });
    expect(getGameCalendar).toHaveBeenNthCalledWith(1, 19001901);
    expect(getGameCalendar).toHaveBeenNthCalledWith(2, null);
    expect(page.selectedSeason?.id).toBe(20262027);
    expect(getGamesByDate).toHaveBeenCalledWith(20262027, "2026-12-13");
  });

  it("returns an empty slate without another read when no schedule exists", async () => {
    vi.mocked(getGameCalendar).mockResolvedValue({ seasons: [], gameDates: [] });
    const page = await loadGamesPage({ searchParams: Promise.resolve({}) });
    expect(page.selectedSeason).toBeUndefined();
    expect(page.visibleGames).toEqual([]);
    expect(getGameCalendar).toHaveBeenCalledOnce();
    expect(getGamesByDate).not.toHaveBeenCalled();
  });
});
