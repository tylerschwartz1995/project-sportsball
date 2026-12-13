import { LineHeaders, LineCells } from "@/features/analytics/line-metrics";
import Link from "@/components/ui/exploration-link";
import { SortableTable } from "@/components/ui/sortable-table";
import { SortableHeader } from "@/components/ui/sortable-header";
import { TableScroll } from "@/components/ui/table-scroll";
import type { MoneyPuckSeasonUnitStats } from "@/contracts/season-unit";
import { formatMinutes } from "@/features/analytics/directory/logic";

export function TeamLinesTable({ title, rows, seasonId }: {
  title: string; rows: MoneyPuckSeasonUnitStats[]; seasonId: number;
}) {
  return <section aria-label={title}>
    {rows.length ? <div className="workspace-data-table-shell">
      <SortableTable defaultSortKey="iceTime">
        <TableScroll>
          <table className="workspace-table workspace-table-semantic mobile-unit-table">
            <colgroup><col style={{ width: "340px" }} /><col className="workspace-col-percentage" span={7} /></colgroup>
            <thead><tr>
              <SortableHeader label="Players" sticky sortKey="players" align="left" defaultDirection="asc" />
              <SortableHeader label="GP" sortKey="games" />
              <SortableHeader label="TOI" sortKey="iceTime" description="Minutes played together at 5-on-5 in this regular season." />
              <LineHeaders />
            </tr></thead>
            <tbody>{[...rows].sort((a, b) => b.iceTimeSeconds - a.iceTimeSeconds).map(row => <tr key={row.unitKey}>
              <td className="workspace-sticky-entity text-left"><div className="overflow-hidden text-ellipsis whitespace-nowrap" title={row.players.map(player => player.name).join(" / ")}>{row.players.map((player, index) => <span key={player.nhlPlayerId}>
                {index > 0 ? <span className="text-[var(--muted)]"> / </span> : null}
                <Link href={`/players/${player.nhlPlayerId}?season=${seasonId}&phase=regular`} title={player.name} aria-label={player.name}>{shortPlayerName(player.name)}</Link>
              </span>)}</div></td>
              <td className="workspace-semantic-number">{row.gamesPlayed}</td>
              <td className="workspace-semantic-number" data-sort-value={row.iceTimeSeconds}>{formatMinutes(row.iceTimeSeconds)}</td>
              <LineCells row={row} />
            </tr>)}</tbody>
          </table>
        </TableScroll>
      </SortableTable>
      {rows.length === 500 ? <p className="p-3 text-sm text-[var(--muted)]">Showing up to 500 recorded combinations.</p> : null}
    </div> : <p className="workspace-empty-state">No combinations match this selection.</p>}
  </section>;
}

function shortPlayerName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${Array.from(first)[0]}. ${rest.join(" ")}` : name;
}
