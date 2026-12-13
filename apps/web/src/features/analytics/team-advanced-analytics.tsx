"use client";
import { PlayoffHitsNote, TeamMetricHeaders, TeamMetricCells } from "@/features/analytics/team-metrics";
import { MetricView, useDetailedMetrics } from "@/features/analytics/metric-view";
import { TableScroll } from "@/components/ui/table-scroll";

import type { MoneyPuckTeamSeason } from "@/contracts/advanced";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";

export function TeamAdvancedAnalytics({
  phase,
  data,
  seasonId,
}: {
  phase: "regular" | "playoffs";
  data: MoneyPuckTeamSeason | null;
  seasonId: number;
}) {
  const detailed = useDetailedMetrics();
  if (!data) {
    return <AdvancedUnavailable seasonId={seasonId} entity="team" />;
  }

  return (
    <section className="workspace-width-standard mt-8" aria-label="Team advanced stats">
      <MetricView />
      <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--table-background)]">
        <SortableTable key={String(detailed)}>
        <TableScroll className="overflow-x-auto">
          <table className="modern-table-readable workspace-table workspace-table-dense workspace-table-semantic min-w-[760px]">
            <colgroup>
              <col className="workspace-col-entity" />
              <col className="workspace-col-percentage" span={detailed ? 10 : 7} />
            </colgroup>
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                <SortableHeader label="Situation" sortKey="situation" align="left" defaultDirection="asc" sticky />
                <TeamMetricHeaders detailed={detailed} />
              </tr>
            </thead>
            <tbody>
              {data.situations.filter((row) => ["all", "5on5", "5on4", "4on5"].includes(row.situation)).map((row) => (
                <tr key={row.situation}>
                  <td className="workspace-sticky-entity text-left">{situationLabel(row.situation)}</td>
                  <TeamMetricCells row={row} detailed={detailed} />
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        </SortableTable>
      </div>
      {phase === "playoffs" && <PlayoffHitsNote />}
    </section>
  );
}

function AdvancedUnavailable({
  seasonId,
  entity,
}: {
  seasonId: number;
  entity: "team" | "player";
}) {
  return (
    <section className="mt-12 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-6">
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--accent-secondary)]">
        Advanced analytics
      </p>
      <h3 className="mt-2 text-xl font-semibold text-[var(--foreground)]">
        MoneyPuck data unavailable
      </h3>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        {seasonId < 20082009
          ? "MoneyPuck season summaries begin with the 2008–09 season."
          : `No MoneyPuck ${entity} season summary is stored for this selection.`}
      </p>
    </section>
  );
}

function situationLabel(situation: string): string {
  const labels: Record<string, string> = {
    all: "All situations",
    "5on5": "5-on-5",
    "5on4": "5-on-4",
    "4on5": "4-on-5",
    other: "Other",
  };
  return labels[situation] ?? situation;
}
