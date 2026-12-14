import { describe, expect, it } from "vitest";

import {
  gameStep, performanceRoute, performanceRouteContext, repeatGameStep,
  sessionActivity, validRouteContext,
} from "@/lib/performance-route-context";

describe("performanceRouteContext", () => {
  it("distinguishes opening, switching and repeating without retaining a URL", () => {
    const url = (path: string) => new URL(path, "https://example.test");
    const day = url("/games?date=2025-10-07");
    const game = url("/games/1234567?returnTo=private");
    const flow = url("/games/1234567?view=game-flow&phase=playoffs");
    expect(gameStep(day, url("/games?date=2025-10-08"))).toBe("day");
    expect(gameStep(day, game)).toBe("open");
    expect(gameStep(game, day)).toBe("return");
    expect(gameStep(game, flow)).toBe("game-flow");
    expect(repeatGameStep(gameStep(game, flow))).toBe("repeat-game-flow");
    expect(gameStep(flow, url("/games/1234567?view=game-flow&flowChart=pressure"))).toBeUndefined();
    expect(gameStep(game, url("/games/1234567?view=private"))).toBeUndefined();
    expect(validRouteContext({ gameStep: "repeat-private" })).toBe(false);
  });

  it("separates first activity and coarse gaps between checks", () => {
    expect(sessionActivity(undefined, 5)).toBe("first");
    expect(sessionActivity(0, 9_999)).toBe("recent");
    expect(sessionActivity(0, 10_000)).toBe("pause");
    expect(sessionActivity(0, 300_000)).toBe("idle");
  });

  it("only collects known paths and fixed labels", () => {
    expect(performanceRoute("/players/12345/games")).toBe("players/game-log");
    expect(performanceRoute("/teams/other")).toBeUndefined();
    expect(performanceRoute("/account/security")).toBeUndefined();
    expect(performanceRouteContext(new URLSearchParams({ view: "sensitive", type: "skaters", phase: "private" })))
      .toEqual({ routeSubView: "skaters" });
  });

  it("captures bounded route dimensions without retaining the full query", () => {
    const params = new URLSearchParams({
      season: "20252026",
      view: "strength",
      sos: "expected-goals",
      phase: "regular",
      q: "Tyler's private search",
    });

    expect(performanceRouteContext(params)).toEqual({
      routeView: "strength",
      routeSubView: "expected-goals",
      routePhase: "regular",
    });
  });

  it("uses section and display aliases for routes without a view parameter", () => {
    expect(
      performanceRouteContext(
        new URLSearchParams({ section: "careers", display: "progress" }),
      ),
    ).toEqual({ routeView: "careers", routeSubView: "progress" });
  });

  it("drops unexpected or high-cardinality values", () => {
    expect(
      performanceRouteContext(
        new URLSearchParams({ view: "../secret", phase: "x".repeat(41) }),
      ),
    ).toEqual({});
  });
});
