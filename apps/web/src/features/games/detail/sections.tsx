import type { MoneyPuckSkaterGameSituation, MoneyPuckGoalieGameSituation } from "@/contracts/advanced-game";
import { TableScroll } from "@/components/ui/table-scroll";
import Link from "@/components/ui/exploration-link";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";
import {
  DataTableShell,
} from "@/components/ui/ui-primitives";
import {
  type GameBoxScoreTeam,
  type GameGoalieStats,
  type GameSkaterStats,
  type GameSummary
} from "@/contracts/game";
import type { Matchup } from "@/data/matchup";
import { TeamGameRecord } from "@/features/teams/team-game-record";
import { TeamLogo } from "@/features/teams/team-logo";
import { formatPlayerPosition } from "@/lib/player-position";
import { formatSavePercentage, formatSigned, formatTimeOnIce } from './logic';

export function ScoreTeam({
  preview,
  gameType,
  team,
  seasonId,
  home = false,
  winner,
}: {
  team: GameSummary["awayTeam"];
  seasonId: number;
  home?: boolean;
  winner: boolean;
  preview?: Matchup["away"];
  gameType: number;
}) {
  return (
    <Link className="game-side" data-away={!home || undefined} data-team-code={team.abbreviation} data-winner={winner || undefined}
      href={`/teams/${team.nhlTeamId}?season=${seasonId}${gameType === 3 ? "&phase=playoffs" : ""}`}>
      <TeamLogo {...team} size="compact" decorative />
      <div>
        <strong>{team.name}</strong>
        <div className="game-side-meta">
          <span>{home ? "Home" : "Away"}</span>
          {preview?.division && <span>{preview.division}</span>}
          {!preview && team.score !== null && <TeamGameRecord record={team.record} />}
          {!preview && team.shotsOnGoal !== null && <span>{team.shotsOnGoal} shots</span>}
        </div>
      </div>
      {preview && <strong className="tabular-nums">{gameType === 3 ? `${team.record.wins}–${team.record.losses}` : <TeamGameRecord record={team.record} />}</strong>}
      {!preview && team.score !== null && <strong className="game-goals">{team.score}</strong>}
    </Link>
  );
}

export function SkaterTable({
  players,
  advanced = [],
  seasonId,
  team,
}: {
  players: GameSkaterStats[];
  advanced?: MoneyPuckSkaterGameSituation[];
  seasonId: number;
  team: GameBoxScoreTeam;
}) {
  const byPlayer = new Map(advanced
    .filter(row => row.situation === "all" && row.team.nhlTeamId === team.nhlTeamId)
    .map(row => [row.player.nhlPlayerId, row]));
  return (
    <DataTableShell>
      <SortableTable defaultSortKey="points">
        <TableScroll className="workspace-table-scroll">
          <table className="workspace-table workspace-table-dense workspace-table-semantic min-w-[1200px]">
            <colgroup>
              <col className="workspace-col-entity" />
              <col className="workspace-col-stat" span={8} />
              <col className="workspace-col-time" />
              <col className="workspace-col-stat" span={3} />
            </colgroup>
            <caption className="sr-only">{team.name} skater box score</caption>
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-left text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                <SortableHeader label="Player" sortKey="player" align="left" defaultDirection="asc" />
                <SortableHeader label="G" sortKey="goals" />
                <SortableHeader label="A" sortKey="assists" />
                <SortableHeader label="PTS" sortKey="points" />
                <SortableHeader label="+/-" sortKey="plusMinus" />
                <SortableHeader label="S" sortKey="shots" />
                <SortableHeader label="Hits" sortKey="hits" description="Hits credited to the skater in this game, across all situations." />
                <SortableHeader label="BLK" sortKey="blocks" />
                <SortableHeader label="PIM" sortKey="penaltyMinutes" />
                <SortableHeader label="TOI" sortKey="timeOnIce" />
                <SortableHeader label="ixG" sortKey="individualExpectedGoals" description="Individual expected goals in this game, all situations." />
                <SortableHeader label="CF%" sortKey="corsiPercentage" description="Team shot-attempt share while this player was on the ice, all situations." />
                <SortableHeader label="xG%" sortKey="expectedGoalsPercentage" description="Share of expected goals for the player's team while on the ice, all situations." />
              </tr>
            </thead>
            <tbody>
              {players.map((player) => {
                const metrics = byPlayer.get(player.nhlPlayerId);
                return (
                <tr
                  key={player.nhlPlayerId}
                  className="border-b border-[var(--border)] text-[var(--foreground-soft)] last:border-0 hover:bg-[var(--surface-subtle)]"
                >
                  <td className="px-4 py-3">
                    <div>
                      <Link
                        href={`/players/${player.nhlPlayerId}?season=${seasonId}`}
                        className="workspace-entity-name font-medium text-[var(--foreground)] transition hover:text-[var(--accent)]"
                      >
                        {player.name}
                      </Link>
                      <span className="box-player-meta ml-2 text-xs text-[var(--muted)]">
                        {player.sweaterNumber === null
                          ? ""
                          : `#${player.sweaterNumber} · `}
                        {formatPlayerPosition(player.position)}
                      </span>
                    </div>
                  </td>
                  <NumericCell value={player.goals} />
                  <NumericCell value={player.assists} />
                  <NumericCell value={player.points} highlight />
                  <NumericCell value={formatSigned(player.plusMinus)} />
                  <NumericCell value={player.shotsOnGoal} />
                  <NumericCell value={player.hits} />
                  <NumericCell value={player.blockedShots} />
                  <NumericCell value={player.penaltyMinutes} />
                  <NumericCell value={formatTimeOnIce(player.timeOnIceSeconds)} />
                  <NumericCell value={formatAdvanced(metrics?.individualExpectedGoals)} />
                  <NumericCell value={formatAdvanced(metrics?.onIceCorsiPercentage, true)} />
                  <NumericCell value={formatAdvanced(metrics?.onIceExpectedGoalsPercentage, true)} />
                </tr>
              );
              })}
            </tbody>
          </table>
        </TableScroll>
      </SortableTable>
    </DataTableShell>
  );
}

export function GoalieTable({
  players,
  advanced = [],
  seasonId,
  team,
}: {
  players: GameGoalieStats[];
  advanced?: MoneyPuckGoalieGameSituation[];
  seasonId: number;
  team: GameBoxScoreTeam;
}) {
  const byPlayer = new Map(advanced
    .filter(row => row.situation === "all" && row.team.nhlTeamId === team.nhlTeamId)
    .map(row => [row.player.nhlPlayerId, row]));
  return (
    <DataTableShell>
      <SortableTable secondaryColumns={[7, 8]} defaultSortKey="shotsAgainst">
        <TableScroll className="workspace-table-scroll">
          <table className="workspace-table workspace-table-dense workspace-table-semantic min-w-[1100px]">
            <colgroup>
              <col className="workspace-col-entity" />
              <col className="workspace-col-stat" span={4} />
              <col className="workspace-col-percentage" />
              <col className="workspace-col-split" span={2} />
              <col className="workspace-col-time" />
              <col className="workspace-col-stat" span={2} />
            </colgroup>
            <caption className="sr-only">{team.name} goalie box score</caption>
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-left text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                <SortableHeader label="Goalie" sortKey="goalie" align="left" defaultDirection="asc" />
                <SortableHeader label="DEC" sortKey="decision" defaultDirection="asc" />
                <SortableHeader label="SA" sortKey="shotsAgainst" />
                <SortableHeader label="SV" sortKey="saves" />
                <SortableHeader label="GA" sortKey="goalsAgainst" defaultDirection="asc" />
                <SortableHeader label="SV%" sortKey="savePercentage" />
                <SortableHeader label="EV SV/GA" sortKey="evenStrength" />
                <SortableHeader label="PP SV/GA" sortKey="powerPlay" />
                <SortableHeader label="TOI" sortKey="timeOnIce" />
                <SortableHeader label="xGA" sortKey="expectedGoalsAgainst" description="Expected goals against this goalie in this game, all situations." />
                <SortableHeader label="GSAx" sortKey="goalsSavedAboveExpected" description="Expected goals against minus goals allowed, all situations. Positive values mean goals saved above expected." />
              </tr>
            </thead>
            <tbody>
              {players.map((player) => {
                const metrics = byPlayer.get(player.nhlPlayerId);
                return (
                <tr
                  key={player.nhlPlayerId}
                  className="border-b border-[var(--border)] text-[var(--foreground-soft)] last:border-0 hover:bg-[var(--surface-subtle)]"
                >
                  <td className="px-4 py-3">
                    <div>
                      <Link
                        href={`/players/${player.nhlPlayerId}?season=${seasonId}`}
                        className="workspace-entity-name font-medium text-[var(--foreground)] transition hover:text-[var(--accent)]"
                      >
                        {player.name}
                      </Link>
                      <span className="box-player-meta ml-2 text-xs text-[var(--muted)]">
                        {player.starter ? "Starter" : "Backup"}
                      </span>
                    </div>
                  </td>
                  <NumericCell value={player.decision ?? "—"} />
                  <NumericCell value={player.shotsAgainst} />
                  <NumericCell value={player.saves} />
                  <NumericCell value={player.goalsAgainst} />
                  <NumericCell
                    value={formatSavePercentage(player.savePercentage)}
                    highlight
                  />
                  <NumericCell
                    value={`${player.evenStrengthSaves}/${player.evenStrengthGoalsAgainst}`}
                  />
                  <NumericCell
                    value={`${player.powerPlaySaves}/${player.powerPlayGoalsAgainst}`}
                  />
                  <NumericCell
                    value={
                      player.timeOnIceSeconds
                        ? formatTimeOnIce(player.timeOnIceSeconds)
                        : "DNP"
                    }
                  />
                  <NumericCell value={formatAdvanced(metrics?.expectedGoalsAgainst)} />
                  <NumericCell value={formatAdvanced(
                    metrics?.expectedGoalsAgainst != null && metrics.goalsAgainst != null
                      ? metrics.expectedGoalsAgainst - metrics.goalsAgainst : null
                  )} />
                </tr>
              );
              })}
            </tbody>
          </table>
        </TableScroll>
      </SortableTable>
    </DataTableShell>
  );
}

export function NumericCell({
  value,
  highlight = false,
}: {
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <td
      className={`workspace-semantic-number px-3 py-3 text-center tabular-nums ${highlight ? "font-semibold text-[var(--accent)]" : "text-[var(--foreground-soft)]"
        }`}
    >
      {value}
    </td>
  );
}

function formatAdvanced(value: number | null | undefined, percentage = false): string {
  if (value == null) return "—";
  return percentage ? `${(value * 100).toFixed(1)}%` : value.toFixed(2);
}
