import type { Meeting } from "@/data/matchup";

export function summarizeMeetings(rows: Meeting[], playoffs: boolean) {
  // Newest first. A run can extend beyond the ten games on display.
  const latestWinner = rows[0]?.aGoals > rows[0]?.bGoals ? "a" : "b";
  const firstChange = rows.findIndex((r) =>
    latestWinner === "a" ? r.bGoals > r.aGoals : r.aGoals > r.bGoals,
  );
  const streak = firstChange < 0 ? rows.length : firstChange;
  const aWins = rows.filter((r) => r.aGoals > r.bGoals).length;
  const bWins = rows.length - aWins;
  function record(wins: number, losses: number, side: "a" | "b") {
    if (playoffs) return `${wins}–${losses}`;
    const lost = rows.filter((r) =>
      side === "a" ? r.aGoals < r.bGoals : r.bGoals < r.aGoals,
    );
    if (lost.some((r) => !r.period)) return "—";
    const ot = lost.filter(
      (r) => r.period === "OT" || r.period === "SO",
    ).length;
    return `${wins}–${losses - ot}–${ot}`;
  }
  function total(
    key: "aShots" | "bShots" | "aXg" | "bXg" | "aGoals" | "bGoals",
  ) {
    let sum = 0;
    for (const row of rows) {
      const value = row[key];
      if (value === null) return null;
      sum += value;
    }
    return sum;
  }
  const ax = total("aXg"),
    bx = total("bXg");
  const xg = ax !== null && bx !== null ? ax + bx : null;
  const perGame = (value: number | null) =>
    rows.length && value !== null ? value / rows.length : null;
  return {
    latestWinner,
    streak,
    aWins,
    bWins,
    aRecord: record(aWins, bWins, "a"),
    bRecord: record(bWins, aWins, "b"),
    aGoals: total("aGoals"),
    bGoals: total("bGoals"),
    aRate: perGame(total("aGoals")),
    bRate: perGame(total("bGoals")),
    aShots: perGame(total("aShots")),
    bShots: perGame(total("bShots")),
    aShare: xg && ax !== null ? ax / xg : null,
    bShare: xg && bx !== null ? bx / xg : null,
  };
}
