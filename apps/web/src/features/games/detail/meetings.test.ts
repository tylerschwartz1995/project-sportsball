import { expect, it } from "vitest";
import type { Meeting } from "@/data/matchup";
import { summarizeMeetings } from "./meetings";

const game: Meeting = {
  game: 1,
  date: "2025-10-15",
  reversed: false,
  aCode: "MTL",
  bCode: "TOR",
  period: "SO",
  aGoals: 3,
  bGoals: 2,
  aShots: 28,
  bShots: 32,
  aXg: 1,
  bXg: 1,
};

it("keeps preview order across venues and weights expected goals by volume", () => {
  const rows = [
    game,
    {
      ...game,
      reversed: true,
      period: "REG",
      aGoals: 1,
      bGoals: 4,
      aShots: 30,
      aXg: 5,
      bXg: 3,
    },
  ];
  expect(summarizeMeetings(rows, false)).toMatchObject({
    aRecord: "1–1–0",
    bRecord: "1–0–1",
    aGoals: 4,
    bGoals: 6,
    aRate: 2,
    bRate: 3,
    aShots: 29,
    aShare: 0.6,
    bShare: 0.4,
  });
  expect(summarizeMeetings([{ ...game, period: "OT" }], true).bRecord).toBe(
    "0–1",
  );
});

it("suppresses incomplete metrics without losing covered values", () => {
  expect(
    summarizeMeetings(
      [game, { ...game, period: null, aShots: null, bXg: null }],
      false,
    ),
  ).toMatchObject({
    aShots: null,
    bShots: 32,
    aShare: null,
    bShare: null,
    bRecord: "—",
    aGoals: 6,
  });
});

it("counts only consecutive wins from the most recent meeting across venues", () => {
  const loss = { ...game, aGoals: 1, bGoals: 3 };
  expect(
    summarizeMeetings([loss, { ...loss, reversed: true }, game, loss], false),
  ).toMatchObject({ latestWinner: "b", streak: 2 });
  expect(summarizeMeetings([game, loss], false)).toMatchObject({
    latestWinner: "a",
    streak: 1,
  });
  expect(summarizeMeetings(Array(10).fill(game), false).streak).toBe(10);
});
