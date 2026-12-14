"use client";

import { useEffect, useId, useMemo, useState, type PointerEvent } from "react";
import { ChartFilterButton, ChartFilterGroup } from "@/components/charts/chart-controls";
import { useUrlChoice } from "@/components/ui/use-shareable-state";
import type { GameFlow, GameFlowPoint } from "@/contracts/game-flow";
import { flowPlot, type GameFlowView } from "./flow-plot";

export function GameFlowChart({ flow }: { flow: GameFlow }) {
  const [view, setView] = useUrlChoice<GameFlowView>("flowChart", ["cumulative", "pressure"], "cumulative");
  const { points } = flow;
  const [time, setTime] = useState(flow.gameEndSeconds);
  const [sample, setInspect] = useState<number | null>(null);
  const inspect = sample !== null && points[sample] ? sample : null;
  const tooltip = useId();
  const showing = inspect !== null;
  useEffect(() => {
    if (!showing) return;
    const dismiss = () => setInspect(null);
    const leave = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Tab") dismiss();
    };
    // Touch has no hover exit. Dismiss on the next tap rather than on
    // slider blur, which WebKit fires after the new puck was selected.
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", leave);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", leave);
    };
  }, [showing]);
  const index = Math.max(0, points.findLastIndex(sample => sample.gameTimeSeconds <= time));
  const point = points[index];
  const clock = `${periodLabel(point.period, point.period > 3 ? "OT" : "REG")} · ${formatClock(point.periodTimeSeconds)}`;
  const awayXg = view === "pressure" ? point.awayPressureExpectedGoals : point.awayCumulativeExpectedGoals;
  const homeXg = view === "pressure" ? point.homePressureExpectedGoals : point.homeCumulativeExpectedGoals;
  const values = `${flow.awayTeam.abbreviation} ${awayXg.toFixed(2)} · ${flow.homeTeam.abbreviation} ${homeXg.toFixed(2)} xG`;
  return (
    <section className="mt-6" aria-label="Game Flow">
      <div className="workspace-game-flow reference-game-flow-panel">
        <div className="workspace-game-flow-controls">
          <ChartFilterGroup label="View" hideLabel>
            <ChartFilterButton
              active={view === "cumulative"}
              label="Cumulative Chances"
              onClick={() => setView("cumulative")}
            />
            <ChartFilterButton
              active={view === "pressure"}
              label="5-minute pressure"
              onClick={() => setView("pressure")}
            />
          </ChartFilterGroup>
          <p>
            {view === "pressure"
              ? "Five-minute xG advantage. Pressure resets each period."
              : "Expected goals from the start of the game."}
          </p>
        </div>

        <div className="workspace-game-flow-chart">
          {view === "pressure" ? (
            <div className="workspace-game-flow-pressure-axis" aria-hidden="true">
              <span data-chart-side="above">
                <strong>{flow.awayTeam.abbreviation}</strong>
                <b>↑</b>
              </span>
              <small>Even</small>
              <span data-chart-side="below">
                <strong>{flow.homeTeam.abbreviation}</strong>
                <b>↓</b>
              </span>
            </div>
          ) : null}
          <FlowPlot flow={flow} view={view} index={index} inspect={inspect} onInspect={setInspect} />
          {inspect !== null && (
            <div id={tooltip} role="tooltip" className="flow-tip" data-align={points[inspect].gameTimeSeconds < flow.gameEndSeconds / 2 ? "right" : "left"}>
              <GameFlowTooltip flow={flow} view={view} point={points[inspect]} />
            </div>
          )}
        </div>

        {view === "cumulative" ? (
          <div className="workspace-game-flow-key" aria-label="Chart legend">
            <span><i data-series="primary" />{flow.awayTeam.name}</span>
            <span><i data-series="secondary" />{flow.homeTeam.name}</span>
          </div>
        ) : null}

        <div className="flow-time">
          <div><strong>{clock}</strong><span>{values}</span></div>
          <input type="range" min={0} max={flow.gameEndSeconds} value={time}
            aria-label="Game time" aria-valuetext={`${clock}, ${values}`}
            aria-describedby={showing ? tooltip : undefined}
            onChange={event => { setTime(event.currentTarget.valueAsNumber); setInspect(null); }}
            onKeyDown={event => {
              const next = event.key === "ArrowRight" || event.key === "ArrowUp";
              if (!next && event.key !== "ArrowLeft" && event.key !== "ArrowDown") return;
              event.preventDefault();
              const nextIndex = index + (next ? 1 : -1);
              if (points[nextIndex]) {
                setTime(points[nextIndex].gameTimeSeconds);
                setInspect(nextIndex);
              }
            }}
          />
          {flow.endedInShootout && <p>Expected goals exclude the shootout.</p>}
        </div>
      </div>
    </section>
  );
}

function FlowPlot({ flow, view, index, inspect, onInspect }: {
  flow: GameFlow;
  view: GameFlowView;
  index: number;
  inspect: number | null;
  onInspect: (index: number | null) => void;
}) {
  const { ticks, series, x } = useMemo(() => flowPlot(flow, view), [flow, view]);
  const gradient = useId();
  const pressure = view === "pressure";
  const pct = (value: number) => value / 10 + "%";
  const at = (time: number) => time * 100 / flow.gameEndSeconds + "%";

  function select(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - bounds.left;
    const py = event.clientY - bounds.top;
    // A puck can span several samples on a narrow screen. Its entire hit
    // area should select the goal, even when the pointer is off-centre.
    const pucks = Math.abs(py - bounds.height * 0.94) <= 13;
    const time = px / bounds.width * flow.gameEndSeconds;
    let nearest = 0;
    for (let i = 1; i < x.length; i++) {
      if (Math.abs(flow.points[i].gameTimeSeconds - time) <
        Math.abs(flow.points[nearest].gameTimeSeconds - time)) nearest = i;
    }
    if (pucks) {
      let distance = 13;
      for (const goal of flow.goals) {
        const gap = Math.abs(goal.gameTimeSeconds - time) * bounds.width / flow.gameEndSeconds;
        if (gap >= distance) continue;
        const sample = flow.points.findIndex(point => point.gameTimeSeconds === goal.gameTimeSeconds);
        if (sample >= 0) {
          nearest = sample;
          distance = gap;
        }
      }
    }
    onInspect(nearest);
  }
  return (
    <div className="flow-plot" data-pressure={pressure || undefined} role="img" aria-label={chartAriaLabel(flow, view)}>
      <span className="flow-y-title">Expected goals</span>
      <svg width="100%" height="100%" overflow="visible" aria-hidden="true"
        onPointerDown={select} onPointerMove={select}
        onPointerLeave={event => { if (event.pointerType !== "touch") onInspect(null); }}
        onPointerCancel={() => onInspect(null)}>
        {ticks.map((tick, i) => {
          const y = i * 25 + "%";
          const middle = pressure && i === 2;
          return (
            <g key={i}>
              <line x1="-12" x2="100%" y1={y} y2={y} strokeWidth={middle ? 1.5 : 1}
                stroke={middle ? "var(--chart-reference)" : i === 4 ? "var(--chart-axis)" : "var(--chart-grid)"} />
              <text x="-20" y={y} textAnchor="end" dominantBaseline="central">{formatAxisTick(tick)}</text>
            </g>
          );
        })}
        {periodTicks(flow.gameEndSeconds).map(time => (
          <g key={time}>
            {time > 0 && <line x1={at(time)} x2={at(time)} y2="100%" stroke="var(--chart-reference)" />}
            <text x={at(time)} y="100%" dy="18" textAnchor="middle">{periodTickLabel(time)}</text>
          </g>
        ))}
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" width="100%" height="100%" overflow="visible">
          {pressure && (
            <>
              <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="1000">
                <stop offset="50%" stopColor="var(--chart-primary)" />
                <stop offset="50%" stopColor="var(--chart-secondary)" />
              </linearGradient>
              <path d={series[0].path + "L1000,500H0Z"} fill={`url(#${gradient})`} fillOpacity={0.23} />
            </>
          )}
          {series.map(line => (
            <path key={line.color} data-game-flow-series="" d={line.path} fill="none" stroke={line.color}
              strokeWidth={pressure ? 2.3 : 2.7} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {flow.goals.map(goal => {
          const away = goal.team.nhlTeamId === flow.awayTeam.nhlTeamId;
          const i = flow.points.findIndex(sample => sample.gameTimeSeconds === goal.gameTimeSeconds);
          if (i < 0) return null;
          return (
            <g key={goal.sourceShotId}>
              <line x1={pct(x[i])} x2={pct(x[i])} y1="94%" y2={pct(series[pressure || away ? 0 : 1].y[i])}
                stroke={away ? "var(--chart-primary)" : "var(--chart-secondary)"}
                strokeDasharray="2 3" strokeOpacity={0.68} strokeWidth={1.25} />
              <svg x={pct(x[i])} y="94%" width="1" height="1" overflow="visible">
                <PuckGoalMarker series={away ? "primary" : "secondary"} />
              </svg>
            </g>
          );
        })}
        <line x1={pct(x[index])} x2={pct(x[index])} y2="100%" stroke="var(--accent)" strokeDasharray="4 3" />
        {inspect !== null && (
          <g pointerEvents="none">
            <line x1={pct(x[inspect])} x2={pct(x[inspect])} y2="100%" stroke="var(--chart-reference)" />
            {series.map(line => (
              <circle key={line.color} cx={pct(x[inspect])} cy={pct(line.y[inspect])} r="4"
                stroke="var(--surface)" strokeWidth={2} fill={line.color} />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}

function PuckGoalMarker({ series }: { series: "primary" | "secondary" }) {
  return (
    <g className="workspace-game-flow-goal-marker" data-goal-series={series}>
      <circle r="12" />
      <ellipse cy="3" rx="6.25" ry="4" />
      <path d="M -6.25 0 L -6.25 3.5 Q 0 7.5 6.25 3.5 L 6.25 0" />
      <ellipse cy="0" rx="6.25" ry="4" />
      <path d="M -3.3 -0.6 Q 0 -2.3 3.3 -0.6" />
    </g>
  );
}

function GameFlowTooltip({ point, flow, view }: {
  point: GameFlowPoint;
  flow: GameFlow;
  view: GameFlowView;
}) {
  const goal = flow.goals.find(
    (candidate) => candidate.gameTimeSeconds === point.gameTimeSeconds,
  );
  const chance = point.biggestChance;

  return (
    <div className="workspace-chart-tooltip workspace-game-flow-tooltip">
      <p className="workspace-chart-tooltip-date">
        {periodLabel(point.period, point.period > 3 ? "OT" : "REG")} · {formatClock(point.periodTimeSeconds)}
      </p>
      <p className="workspace-chart-tooltip-game">
        {flow.awayTeam.abbreviation} {point.awayScore}–{point.homeScore} {flow.homeTeam.abbreviation}
      </p>
      {goal ? null : (
        <dl>
          <div>
            <dt>{flow.awayTeam.abbreviation} {view === "pressure" ? "last 5 min" : "total"}</dt>
            <dd>{(view === "pressure" ? point.awayPressureExpectedGoals : point.awayCumulativeExpectedGoals).toFixed(2)} xG</dd>
          </div>
          <div>
            <dt>{flow.homeTeam.abbreviation} {view === "pressure" ? "last 5 min" : "total"}</dt>
            <dd>{(view === "pressure" ? point.homePressureExpectedGoals : point.homeCumulativeExpectedGoals).toFixed(2)} xG</dd>
          </div>
          {view === "pressure" ? (
            <div>
              <dt>Shots in window</dt>
              <dd>{point.awayShotsInWindow}–{point.homeShotsInWindow}</dd>
            </div>
          ) : null}
        </dl>
      )}
      {goal ? (
        <p className="workspace-game-flow-tooltip-event">
          <strong>Goal · {goal.team.abbreviation}</strong>
          <span>{goal.shooterName ?? "Unknown scorer"}</span>
          <span>
            {goal.assists === null
              ? "Assist data unavailable"
              : goal.assists.length > 0
              ? `Assists: ${goal.assists.join(", ")}`
              : "Unassisted"}
          </span>
        </p>
      ) : chance ? (
        <p className="workspace-game-flow-tooltip-event">
          <strong>Best recent chance</strong>
          <span>
            {chance.team.abbreviation} · {chance.shooterName ?? "Unknown shooter"} · {(chance.expectedGoal * 100).toFixed(1)}%
          </span>
        </p>
      ) : (
        <p className="workspace-chart-tooltip-sample">No modeled shots in this stretch.</p>
      )}
    </div>
  );
}

function periodTicks(gameEndSeconds: number): number[] {
  const ticks = [0];
  for (let time = 1_200; time < gameEndSeconds; time += 1_200) {
    ticks.push(time);
  }
  return ticks;
}

function formatAxisTick(value: number): string {
  const tenths = value * 10;
  return Math.abs(tenths - Math.round(tenths)) > 0.001
    ? value.toFixed(2)
    : value.toFixed(1);
}

function periodTickLabel(time: number): string {
  if (time === 0) return "1st";
  const period = Math.floor(time / 1_200) + 1;
  if (period === 2) return "2nd";
  if (period === 3) return "3rd";
  return period === 4 ? "OT" : `${period - 3}OT`;
}

function periodLabel(period: number, periodType: string): string {
  if (period > 4) return `${period - 3}OT`;
  if (periodType === "OT" || period > 3) return "Overtime";
  if (period === 1) return "First period";
  if (period === 2) return "Second period";
  return "Third period";
}

function formatClock(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.round(seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function chartAriaLabel(flow: GameFlow, view: GameFlowView): string {
  const awayTotal = flow.periods.reduce(
    (total, period) => total + period.awayExpectedGoals,
    0,
  );
  const homeTotal = flow.periods.reduce(
    (total, period) => total + period.homeExpectedGoals,
    0,
  );
  return view === "pressure"
    ? `Game Pressure for ${flow.awayTeam.name} and ${flow.homeTeam.name}. Values above centre show ${flow.awayTeam.name} generated the better chances over the previous five minutes; values below centre show ${flow.homeTeam.name} did.`
    : `Cumulative chance quality for ${flow.awayTeam.name} and ${flow.homeTeam.name}. Final expected-goal totals were ${awayTotal.toFixed(2)} for ${flow.awayTeam.name} and ${homeTotal.toFixed(2)} for ${flow.homeTeam.name}.`;
}
