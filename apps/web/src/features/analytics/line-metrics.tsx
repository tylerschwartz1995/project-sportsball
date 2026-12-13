import { SortableHeader } from "@/components/ui/sortable-header";
import type { MoneyPuckSeasonUnitStats } from "@/contracts/season-unit";
import { highDangerShare } from "@/lib/line-metrics";
import { formatPercentage } from "./directory/logic";

type LineStats = Pick<MoneyPuckSeasonUnitStats, "goalsFor" | "goalsAgainst" | "expectedGoalsPercentage" | "corsiPercentage" | "highDangerExpectedGoalsFor" | "highDangerExpectedGoalsAgainst">;

export function LineHeaders() {
  return <>
    <SortableHeader label="GF" sortKey="goalsFor" description="Goals scored while this combination played together at 5-on-5." />
    <SortableHeader label="GA" sortKey="goalsAgainst" description="Goals allowed while this combination played together at 5-on-5." defaultDirection="asc" />
    <SortableHeader label="xG%" sortKey="xg" description="Expected-goal share while this combination played together at 5-on-5." />
    <SortableHeader label="CF%" sortKey="corsi" description="Shot-attempt share while this combination played together at 5-on-5." />
    <SortableHeader label="HD xG%" sortKey="hdXg" nowrap />
  </>;
}

export function LineCells({ row }: { row: LineStats }) {
  const share = highDangerShare(row);
  return <>
    <td className="workspace-semantic-number">{row.goalsFor ?? "—"}</td>
    <td className="workspace-semantic-number">{row.goalsAgainst ?? "—"}</td>
    <td className="workspace-semantic-number" data-sort-value={row.expectedGoalsPercentage}>{formatPercentage(row.expectedGoalsPercentage)}</td>
    <td className="workspace-semantic-number" data-sort-value={row.corsiPercentage}>{formatPercentage(row.corsiPercentage)}</td>
    <td className="workspace-semantic-number" data-sort-value={share}>{formatPercentage(share)}</td>
  </>;
}
