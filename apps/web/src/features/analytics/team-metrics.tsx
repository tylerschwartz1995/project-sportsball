import type { MoneyPuckTeamSituation } from "@/contracts/advanced";
import { SortableHeader } from "@/components/ui/sortable-header";
import { perSixty } from "@/lib/per-sixty";
import { formatDecimal, formatPercentage } from "./directory/logic";
import { ValueCell } from "./directory/sections/cells";

type TeamMetrics = Omit<MoneyPuckTeamSituation, "shotAttemptsFor" | "shotAttemptsAgainst">;

export function PlayoffHitsNote() {
  return <p className="workspace-table-note">Playoff hit totals are available in Basic Stats. MoneyPuck playoff summaries lack hits by situation.</p>;
}

export function TeamMetricHeaders() {
  return <>
    <SortableHeader label="xGF/60" sortKey="xGoalsFor" nowrap />
    <SortableHeader label="xGA/60" sortKey="xGoalsAgainst" defaultDirection="asc" nowrap />
    <SortableHeader label="xG%" sortKey="xgPercentage" />
    <SortableHeader label="CF%" sortKey="corsiPercentage" />
    <SortableHeader label="HD xG%" sortKey="hdXgPercentage" nowrap />
    <SortableHeader label="Hits/60" sortKey="hitsPer60" nowrap />
    <SortableHeader label="PDO" sortKey="pdo" />
  </>;
}

export function TeamMetricCells({ row }: { row: TeamMetrics }) {
  return <>
    <ValueCell value={formatDecimal(perSixty(row.expectedGoalsFor, row.iceTimeSeconds))} />
    <ValueCell value={formatDecimal(perSixty(row.expectedGoalsAgainst, row.iceTimeSeconds))} />
    <ValueCell value={formatPercentage(row.expectedGoalsPercentage)} />
    <ValueCell value={formatPercentage(row.corsiPercentage)} />
    <ValueCell value={formatPercentage(row.highDangerExpectedGoalsPercentage ?? null)} />
    <ValueCell value={formatDecimal(row.hitsPer60 ?? null)} />
    <ValueCell value={formatDecimal(row.pdo ?? null)} />
  </>;
}
