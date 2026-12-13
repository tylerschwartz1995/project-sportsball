"use client";

import { Fragment } from "react";
import { GameChoices } from "./detail/game-choices";
import type { GameBoxScore, GameSkaterStats } from "@/contracts/game";
import type { PlayByPlayEvent } from "@/contracts/play-by-play";
import type { MoneyPuckGameAnalytics, MoneyPuckTeamGameSituation } from "@/contracts/advanced-game";
import { useUrlChoice } from "@/components/ui/use-shareable-state";
import { UnitTable } from "./game-lines-table";
import { TeamLogo } from "@/features/teams/team-logo";
import Link from "@/components/ui/exploration-link";
import { ShotMaps } from "./shot-map";

export function GameAnalysisPanel({ data, view, boxScore = null, events = [] }: { boxScore?: GameBoxScore | null; events?: PlayByPlayEvent[]; data: MoneyPuckGameAnalytics; view: "team-stats" | "lines" | "shot-map" }) {

  const [side, setSide] = useUrlChoice("lineTeam", ["away", "home"], "away");
  const [type, setType] = useUrlChoice("lineType", ["forwards", "defense"], "forwards");
  const [minimum, setMinimum] = useUrlChoice("lineMin", ["0", "60", "180", "300", "600"], "0");
  const team = side === "away" ? data.game.awayTeam : data.game.homeTeam;
  if (view === "shot-map" && !data.shots.length) {
    return <p className="workspace-empty-state">Shot locations are unavailable for this game.</p>;
  }
  if (view === "shot-map") return <div className="mt-6"><ShotMaps seasonId={data.game.seasonId} shots={data.shots} awayTeam={data.game.awayTeam} homeTeam={data.game.homeTeam} /></div>;
  if (view === "lines") {
    const units = (type === "forwards" ? data.forwardLines : data.defensivePairings)
      .filter(row => row.team.nhlTeamId === team.nhlTeamId);
    const rows = units.filter(row => row.iceTimeSeconds >= Number(minimum));
    const label = type === "forwards" ? "forward lines" : "defence pairings";
    return <section className="mt-6 min-h-[100dvh]">
      <div className="game-choices">
        <GameChoices label="Team" value={side} onChange={setSide}
          options={[["away", data.game.awayTeam.abbreviation], ["home", data.game.homeTeam.abbreviation]]} />
        <GameChoices label="Line Type" value={type} onChange={setType}
          options={[["forwards", "Forwards"], ["defense", "Defence"]]} />
        <GameChoices label="Minimum ice time" value={minimum} onChange={setMinimum}
          options={[["0", "All"], ["60", "1 min"], ["180", "3 min"], ["300", "5 min"], ["600", "10 min"]]} />
      </div>
      <p className="unit-count" role="status">
        {units.length ? `${rows.length} of ${units.length} ${label} · 5-on-5` : `No ${label} recorded for this team.`}
      </p>
      {rows.length ? <UnitTable key={side + type + minimum} title="Players" rows={rows} seasonId={data.game.seasonId} /> : units.length ? <button className="reset-ice" onClick={() => setMinimum("0")}>Clear minimum ice time</button> : null}
    </section>;
  }
  const away = data.teamSituations.find(row => row.team.nhlTeamId === data.game.awayTeam.nhlTeamId && row.situation === "all");
  const home = data.teamSituations.find(row => row.team.nhlTeamId === data.game.homeTeam.nhlTeamId && row.situation === "all");
  const boxes = [boxScore?.awayTeam, boxScore?.homeTeam];
  const totals = (key: "hits" | "blockedShots" | "penaltyMinutes" | "powerPlayGoals") =>
    boxes.map(team => team?.skaters.length
      ? team.skaters.reduce((sum: number, player: GameSkaterStats) => sum + player[key], 0) : null);
  const faceoffs = events.filter(e => e.typeDescription === "faceoff" && e.ownerTeam);
  const faceoffValues = [data.game.awayTeam, data.game.homeTeam].map(team =>
    faceoffs.length
      ? faceoffs.filter(e => e.ownerTeam?.nhlTeamId === team.nhlTeamId).length : null);
  const metrics: { label: string; read?: (row: MoneyPuckTeamGameSituation) => number | null; values?: (number | null)[]; percent?: boolean; integer?: boolean; total?: number; signed?: boolean; neutral?: boolean; description?: string }[] = [
    { label: "Goals", read: r => r.goalsFor, integer: true, description: "Excludes shootout conversions." },
    { label: "Shots on Goal", read: r => r.shotsOnGoalFor, integer: true },
    { label: "Saves", values: boxes.map(team => team?.goalies.length
      ? team.goalies.reduce((sum, goalie) => sum + goalie.saves, 0) : null), integer: true },
    { label: "Shot Attempts", read: r => r.shotAttemptsFor, integer: true },
    { label: "CF%", read: r => r.corsiPercentage, percent: true, description: "Share of all shot attempts." },
    { label: "Expected Goals", read: r => r.expectedGoalsFor },
    { label: "High-Danger xG", read: r => r.highDangerExpectedGoalsFor },
    { label: "Goals Above Expected", signed: true, read: r => r.goalsFor != null && r.expectedGoalsFor != null ? r.goalsFor - r.expectedGoalsFor : null, description: "MoneyPuck goals minus expected goals for all situations; excludes shootout goals." },
    { label: "Faceoffs Won", total: faceoffs.length, values: faceoffValues, integer: true, description: "Recorded faceoffs won. All situations." },
    { label: "Hits", values: totals("hits"), integer: true, neutral: true, description: "Full-game skater box-score total." },
    { label: "Blocked Shots", values: totals("blockedShots"), integer: true, neutral: true, description: "Full-game skater box-score total." },
    { label: "Penalty Minutes", values: totals("penaltyMinutes"), integer: true, neutral: true, description: "Full-game skater penalty minutes; excludes goalie and bench penalties." },
  ];
  return <section className="mt-6">
    <div className="data-table-shell">
      <table className="reference-team-comparison w-full table-fixed">
        <caption className="sr-only">Team statistics for all situations</caption>
        <colgroup><col style={{ width: "30%" }} /><col style={{ width: "40%" }} /><col style={{ width: "30%" }} /></colgroup>
        <thead><tr>
          <th scope="col"><Link href={`/teams/${data.game.awayTeam.nhlTeamId}?season=${data.game.seasonId}`} className="inline-flex items-center justify-center gap-2"><TeamLogo {...data.game.awayTeam} size="compact" decorative />{data.game.awayTeam.abbreviation}</Link></th>
          <th scope="col"><span className="sr-only">Metric</span></th>
          <th scope="col"><Link href={`/teams/${data.game.homeTeam.nhlTeamId}?season=${data.game.seasonId}`} className="inline-flex items-center justify-center gap-2"><TeamLogo {...data.game.homeTeam} size="compact" decorative />{data.game.homeTeam.abbreviation}</Link></th>
        </tr></thead>
        <tbody>{metrics.map(m => {
          const values = m.values ?? [away && m.read ? m.read(away) : null, home && m.read ? m.read(home) : null];
          const formatted = values.map(n => n == null ? "—" : m.percent ? `${(n * 100).toFixed(1)}%` : m.total ? `${n} (${(n / m.total * 100).toFixed(1)}%)` : n.toFixed(m.integer ? 0 : 2));
          const winner = !m.neutral && values[0] != null && values[1] != null && formatted[0] !== formatted[1]
            ? values[0] > values[1] ? 0 : 1 : -1;
          const [a, b] = values;
          // Signed differences are not shares. Do not suggest a split for absent or zero totals.
          const share = a != null && b != null && a >= 0 && b >= 0 && a + b > 0 && !m.signed
            ? a / (a + b) : null;
          return <Fragment key={m.label}>
            <tr>
              <td data-leading={winner === 0}>{formatted[0]}</td>
              <th scope="row" title={m.description}>{m.label}</th>
              <td data-leading={winner === 1}>{formatted[1]}</td>
            </tr>
            {share !== null && <tr className="game-share" aria-hidden="true">
              <td colSpan={3}><div><span style={{ width: `${share * 100}%` }} /></div></td>
            </tr>}
          </Fragment>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
