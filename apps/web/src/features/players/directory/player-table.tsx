"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Pagination } from "@/components/ui/pagination";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { TableScroll } from "@/components/ui/table-scroll";
import type { DirectoryPlayer } from "@/contracts/player";
import { PlayerDirectoryFilters } from "@/features/players/player-directory-filters";
import { PlayerTableIdentity } from "@/features/players/player-table-identity";
import { paginate, parsePage, parseSortDirection } from "@/lib/directory";
import { directoryPageSize, unpackDirectory } from "@/lib/player-directory-data";
import { playerDirectoryClearHref } from "@/lib/player-directory-url";
import { formatPlayerPosition } from "@/lib/player-position";
import type { loadPlayersPage } from "./loader";
import {
  directorySort, goalieTableColumns,
  skaterTableColumns, sortDirectoryPlayers,
} from "./logic";
import { DirectoryEmptyState, DirectoryHeader } from "./sections";

export function PlayerDirectoryTable({
  selectedSeason, seasons, phase, category, query, position, players: data,
}: Omit<Awaited<ReturnType<typeof loadPlayersPage>>, "leaders">) {
  const params = useSearchParams();
  const players = useMemo(() => unpackDirectory(data), [data]);
  const sort = directorySort(category, params.get("sort"));
  const direction = parseSortDirection(params.get("dir") ?? undefined, sort === "name" ? "asc" : "desc");
  const requestedPage = parsePage(params.get("page") ?? undefined);
  const page = paginate(sortDirectoryPlayers(players, sort, direction), requestedPage, directoryPageSize);
  const columns = category === "goalies" ? goalieTableColumns : skaterTableColumns;
  const context = { view: "basic", phase, type: category, q: query, position, sort, dir: direction };
  const seasonId = selectedSeason.id;

  return (
    <>
      <DirectoryHeader
        selectedSeason={selectedSeason} seasons={seasons} phase={phase}
        category={category} params={context}
      />
      <PlayerDirectoryFilters
        key={JSON.stringify([seasonId, phase, category, query, position])}
        seasonId={seasonId} phase={phase} category={category}
        query={query} position={position} sort={sort} direction={direction}
      />
      <div id="player-results" className="scroll-mt-6">
        {page.items.length ? (
          <>
            <div className="workspace-data-table-shell min-w-0">
              <SortableTable
                urlBacked="local" directionParam="dir"
                defaultSortKey={sort} defaultDirection={direction}
              >
                <TableScroll className="overflow-x-auto">
                  <table className="modern-table-readable workspace-table workspace-table-dense workspace-table-semantic min-w-[880px]">
                    <colgroup>
                      <col className="workspace-col-entity" />
                      <col className="workspace-col-stat" span={columns.length} />
                    </colgroup>
                    <thead>
                      <tr className="workspace-data-table-header-row">
                        <SortableHeader
                          label={category === "goalies" ? "Goalie" : "Player"}
                          sticky sortKey="name" align="left" defaultDirection="asc"
                        />
                        {columns.map(column => (
                          <SortableHeader
                            key={column.key}
                            label={column.label}
                            sortKey={column.key}
                            defaultDirection={column.key === "goalsAgainstAverage" ? "asc" : "desc"}
                          />
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {page.items.map(player => (
                        <PlayerRow key={player.nhlPlayerId} player={player} seasonId={seasonId} phase={phase} />
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              </SortableTable>
            </div>
            <Pagination
              localPageKey="page" path="/players"
              currentPage={page.currentPage}
              totalPages={page.totalPages}
              params={{ season: seasonId, ...context }}
              scrollTarget="player-results"
            />
          </>
        ) : (
          <DirectoryEmptyState
            query={query}
            clearHref={playerDirectoryClearHref({ seasonId, phase, category, sort, direction })}
          />
        )}
      </div>
    </>
  );
}

function PlayerRow({
  player, seasonId, phase,
}: {
  player: DirectoryPlayer;
  seasonId: number;
  phase: string;
}) {
  return (
    <tr className="workspace-data-table-row">
      <td className="workspace-sticky-entity workspace-entity-name px-4 py-3">
        <PlayerTableIdentity
          href={`/players/${player.nhlPlayerId}?season=${seasonId}&phase=${phase}`}
          name={player.name}
          position={player.kind === "goalie" ? "G" : formatPlayerPosition(player.position)}
          teams={player.teams}
        />
      </td>
      {player.kind === "skater"
        ? skaterTableColumns.map(column => statCell(column.key, column.value(player)))
        : goalieTableColumns.map(column => statCell(column.key, column.value(player)))}
    </tr>
  );
}

function statCell(key: string, value: number | string | null | undefined) {
  return (
    <td key={key} className="workspace-semantic-number px-3 py-3 text-center tabular-nums text-[var(--foreground-soft)]">
      {value ?? "—"}
    </td>
  );
}
