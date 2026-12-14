import { LineHeaders, LineCells } from "@/features/analytics/line-metrics";
import Link from "@/components/ui/exploration-link";
import { SortableTable } from "@/components/ui/sortable-table";
import { SortableHeader } from "@/components/ui/sortable-header";
import { TableScroll } from "@/components/ui/table-scroll";
import type { TeamLine } from "@/lib/team-lines";
import { formatMinutes } from "@/features/analytics/directory/logic";

export function TeamLinesTable({ title, rows, seasonId, sort, direction, onSortChange }: {
  title: string; rows: TeamLine[]; seasonId: number;
  sort: string; direction: "asc" | "desc";
  onSortChange: (key: string, direction: "asc" | "desc") => void;
}) {
  return <section id="team-lines" aria-label={title} tabIndex={-1}>
    {rows.length ? <div className="workspace-data-table-shell">
      <SortableTable defaultSortKey={sort} defaultDirection={direction} onSortChange={onSortChange}>
        <TableScroll>
          <table className="workspace-table workspace-table-semantic mobile-unit-table">
            <colgroup><col style={{ width: "340px" }} /><col className="workspace-col-percentage" span={7} /></colgroup>
            <thead><tr>
              <SortableHeader label="Players" sticky sortKey="players" align="left" defaultDirection="asc" />
              <SortableHeader label="GP" sortKey="games" />
              <SortableHeader label="TOI" sortKey="iceTime" description="Minutes played together at 5-on-5 in this regular season." />
              <LineHeaders />
            </tr></thead>
            <tbody>{rows.map(row => <tr key={row.unitKey}>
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
    </div> : <p className="workspace-empty-state">No combinations match this selection.</p>}
  </section>;
}

function shortPlayerName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${Array.from(first)[0]}. ${rest.join(" ")}` : name;
}
