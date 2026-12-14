import { TableScroll } from "@/components/ui/table-scroll";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { WorkspacePanel } from "@/components/ui/workspace-primitives";
import type { StandingsEntry, StandingsRecord } from "@/contracts/standings";
import { TeamTableLink } from "@/features/teams/team-table-link";
import {
  StandingsView,
  positionCode,
  statusLabels,
  rankForView,
  standingsColumns,
  standingsSections,
} from "./logic";

export function StandingsTable({
  label,
  standings,
  defaultSortKey,
  defaultDirection,
  view,
  seasonId,
  hasRace,
}: {
  label: string;
  standings: StandingsEntry[];
  defaultSortKey: string;
  defaultDirection: "asc" | "desc";
  view: StandingsView;
  seasonId: number;
  hasRace: boolean;
}) {
  const sections = standingsSections(standings, view, defaultSortKey, defaultDirection);
  return (
    <WorkspacePanel className="standings-panel">
      <SortableTable
        urlBacked
        defaultSortKey={defaultSortKey}
        defaultDirection={defaultDirection}
      >
        <TableScroll aria-label={label} className="workspace-table-scroll">
          <table className="modern-table-readable workspace-table workspace-table-dense team-comparison workspace-standings-table">
            <thead>
              <tr>
                {standingsColumns.map((column) => (
                  <SortableHeader
                    local
                    key={column.key}
                    label={column.label}
                    sortKey={column.key}
                    align={column.align}
                    defaultDirection={column.defaultDirection}
                    description={column.description}
                    sticky={column.key === "team"}
                  />
                ))}
              </tr>
            </thead>
            {sections.map((section) => (
              <tbody key={section.label} aria-label={section.label || undefined}>
                {section.label && (
                  <tr>
                    <th scope="rowgroup" colSpan={standingsColumns.length} className="race-heading">
                      <span>{section.label}</span>
                    </th>
                  </tr>
                )}
                {section.standings.map((team) => {
                  const code = positionCode(team, hasRace);
                  return (
                    <tr
                      key={team.teamId}
                      data-team-code={team.teamAbbreviation}
                      data-cut={
                        (view === "wildcard" &&
                          team.wildcardRank === 2 &&
                          section.standings[0]?.wildcardRank === 1 &&
                          section.standings[1]?.wildcardRank === 2) ||
                        undefined
                      }
                    >
                      <td className="workspace-rank-cell">
                        {rankForView(team, view) ?? "—"}
                      </td>
                      <td className="workspace-sticky-entity px-4 py-3">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <TeamTableLink
                            team={{
                              id: team.teamId,
                              nhlTeamId: team.nhlTeamId,
                              franchiseId: null,
                              abbreviation: team.teamAbbreviation,
                              name: team.teamName,
                            }}
                            href={`/teams/${team.nhlTeamId}?season=${seasonId}`}
                          />
                          {code && (
                            <span data-status={code} title={statusLabels[code]}>
                              <span aria-hidden="true">{code}</span>
                              <span className="sr-only">
                                {statusLabels[code]}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>
                      <NumericCell value={team.points} />
                      <NumericCell value={team.gamesPlayed} />
                      <NumericCell value={team.wins} />
                      <NumericCell value={team.losses} />
                      <NumericCell value={team.overtimeLosses} />
                      <NumericCell
                        value={
                          team.pointPercentage == null
                            ? "—"
                            : `${(team.pointPercentage * 100).toFixed(1)}%`
                        }
                      />
                      <NumericCell value={team.regulationWins} />
                      <RecordCell record={team.lastTen} />
                      <NumericCell
                        value={
                          team.streak
                            ? team.streak.result + team.streak.length
                            : "—"
                        }
                      />
                      <RecordCell record={team.homeRecord} />
                      <RecordCell record={team.awayRecord} />
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </TableScroll>
      </SortableTable>
    </WorkspacePanel>
  );
}

export function NumericCell({ value }: { value: number | string }) {
  return <td className="workspace-number-cell">{value}</td>;
}

function RecordCell({ record }: { record?: StandingsRecord | null }) {
  const games = record
    ? record.wins + record.losses + record.overtimeLosses
    : 0;
  return (
    <td
      className="workspace-number-cell whitespace-nowrap"
      data-sort-value={
        record && games
          ? (record.wins * 2 + record.overtimeLosses) / (games * 2)
          : ""
      }
    >
      {record
        ? `${record.wins}–${record.losses}–${record.overtimeLosses}`
        : "—"}
    </td>
  );
}
