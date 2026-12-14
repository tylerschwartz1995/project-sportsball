import type { GameFlow } from "@/contracts/game-flow";
import { smoothPressureTrend } from "@/lib/game-flow";

export type GameFlowView = "pressure" | "cumulative";

// Both axes use 0…1000 inside the resizable SVG. Labels, pucks and stroke
// widths stay in screen pixels, even before the browser knows the chart size.
export function flowPlot(flow: GameFlow, view: GameFlowView) {
  const { points, gameEndSeconds } = flow;
  const x = points.map(point => 1000 * point.gameTimeSeconds / gameEndSeconds);
  const pressure = view === "pressure";
  const values = pressure ? [smoothPressureTrend(points)] : [
    points.map(point => point.awayCumulativeExpectedGoals),
    points.map(point => point.homeCumulativeExpectedGoals),
  ];
  const peak = Math.max(...values.flat().map(Math.abs));
  const target = Math.max(peak * 1.12, pressure ? 0.5 : 1);
  const step = target <= 1 ? 0.25 : target <= 3 ? 0.5 : target <= 8 ? 1 : 2;
  const max = Math.ceil(target / step) * step;
  const ticks = pressure ? [max, max / 2, 0, max / 2, max] : [max, max * 0.75, max / 2, max / 4, 0];
  const series = values.map((line, index) => {
    const y = line.map(value => (pressure ? 500 : 1000) * (1 - value / max));
    return {
      y,
      path: monotonePath(x, y),
      color: pressure ? "var(--foreground)" : index ? "var(--chart-secondary)" : "var(--chart-primary)",
    };
  });
  return { ticks, series, x };
}

// Cubic Hermite segments through the original samples. Limiting each slope
// to the adjacent rates keeps a flat stretch flat and avoids inventing peaks.
export function monotonePath(x: number[], y: number[]) {
  const rate = (i: number) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
  function slope(i: number) {
    if (i === 0) return rate(0);
    if (i === x.length - 1) return rate(i - 1);
    const left = rate(i - 1);
    const right = rate(i);
    if (left * right <= 0) return 0;
    const average = (y[i + 1] - y[i - 1]) / (x[i + 1] - x[i - 1]);
    return Math.sign(left) * Math.min(Math.abs(average), 2 * Math.abs(left), 2 * Math.abs(right));
  }
  const pair = (a: number, b: number) => Math.round(a * 100) / 100 + "," + Math.round(b * 100) / 100;
  let path = "M" + pair(x[0], y[0]);
  for (let i = 1; i < x.length; i++) {
    if (y[i] === y[i - 1]) {
      if (y[i] !== y[i + 1]) path += "L" + pair(x[i], y[i]);
      continue;
    }
    const dx = (x[i] - x[i - 1]) / 3;
    path += "C" + pair(x[i - 1] + dx, y[i - 1] + dx * slope(i - 1))
      + " " + pair(x[i] - dx, y[i] - dx * slope(i)) + " " + pair(x[i], y[i]);
  }
  return path;
}
