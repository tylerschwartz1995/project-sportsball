import { PlayoffHitsNote, TeamMetricHeaders, TeamMetricCells } from "@/features/analytics/team-metrics";
import { MetricView, useDetailedMetrics } from "@/features/analytics/metric-view";
import { TeamTableLink } from "@/features/teams/team-table-link";
import { SortableHeader } from "@/components/ui/sortable-header";
import type { AdvancedTeamLeaderboardRow } from "@/contracts/advanced-leaderboard";
import { ValueCell } from './cells';
import { LeaderboardFrame } from './table';

export function TeamLeaderboard({ rows, seasonId, phase }: {
  rows: AdvancedTeamLeaderboardRow[];
  seasonId: number;
  phase: "regular" | "playoffs";
}) {
  const detailed = useDetailedMetrics();
  return (
    <>
    <MetricView />
    <LeaderboardFrame key={String(detailed)} count={rows.length} description="Team results" defaultSortKey="xgPercentage">
      <table className="workspace-table workspace-table-dense workspace-table-semantic reference-team-advanced-table min-w-[900px]">
        <colgroup>
          <col className="workspace-col-entity" />
          <col className="workspace-col-percentage" span={detailed ? 11 : 8} />
        </colgroup>
        <thead>
          <tr>
            <SortableHeader label="Team" sortKey="team" align="left" defaultDirection="asc" sticky />
            <SortableHeader label="GP" sortKey="games" />
            <TeamMetricHeaders detailed={detailed} />
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.team.nhlTeamId}>
              <td className="workspace-sticky-entity px-4 py-3 text-left">
                <TeamTableLink team={row.team} href={`/teams/${row.team.nhlTeamId}?season=${seasonId}&phase=${phase}`} />
              </td>
              <ValueCell value={String(row.gamesPlayed)} />
              <TeamMetricCells row={row} detailed={detailed} />
            </tr>
          ))}
        </tbody>
      </table>
    </LeaderboardFrame>
    {phase === "playoffs" && <PlayoffHitsNote />}
    </>
  );
}
