"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { parseSortDirection } from "@/lib/directory";
import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { ViewTabs } from "@/components/ui/view-tabs";
import { SeasonPicker } from "@/features/league/season-picker";
import { useStandingsDirectory } from "@/features/teams/directory/remember";
import type { loadStandingsPage } from "./loader";
import {
  buildGroups,
  parseView,
  standingsColumns,
  formatSnapshotDate,
  positionCode,
  statusLabels,
  type StandingsView,
} from "./logic";
import { StandingsTable } from "./sections";

const labels = {
  overall: "League",
  conference: "Conference",
  division: "Division",
  wildcard: "Playoff Race",
};

export function StandingsPageView({
  selectedSeason,
  seasons,
  standings,
  matchesDirectory,
}: Awaited<ReturnType<typeof loadStandingsPage>>) {
  useStandingsDirectory(selectedSeason?.id, seasons, standings, matchesDirectory);
  const params = useSearchParams();
  const leader = standings[0];
  const available = useMemo(() => ({
    overall: buildGroups(standings, "overall"),
    conference: buildGroups(standings, "conference"),
    division: buildGroups(standings, "division"),
    wildcard: buildGroups(standings, "wildcard"),
  }), [standings]);
  const requestedView = parseView(params.get("view") ?? undefined);
  const view = available[requestedView].length ? requestedView : "overall";
  const groups = available[view];
  const selectedGroup = groups.find(group => group.label === params.get("group")) ?? groups[0];
  const activeSort = standingsColumns.find(column => column.key === params.get("sort"))?.key ?? "points";
  const direction = parseSortDirection(
    params.get("direction") ?? params.get("dir") ?? undefined,
    activeSort === "rank" || activeSort === "team" ? "asc" : "desc",
  );
  const hasRace = available.wildcard.length > 0;
  const group = view === "overall" ? undefined : selectedGroup?.label;
  const sortParams = { sort: activeSort, direction };
  function href(target: StandingsView, selected?: string) {
    const params = new URLSearchParams({
      season: String(selectedSeason?.id),
      view: target,
      ...sortParams,
    });
    if (selected) params.set("group", selected);
    return "/standings?" + params;
  }
  const tabs = (Object.keys(labels) as StandingsView[])
    .filter((id) => available[id].length)
    .map((id) => {
      const match = available[id].find((item) => item.label === group);
      return { id, label: labels[id], href: href(id, match?.label) };
    });
  const codes = new Set(
    selectedGroup?.standings.map((team) => positionCode(team, hasRace)),
  );
  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="standings" />
      <section className="standings-page py-8 sm:py-10">
        <div className="workspace-page-header">
          <h1 className="text-3xl font-semibold">Standings</h1>
          <SeasonPicker
            seasons={seasons}
            selectedSeasonId={selectedSeason?.id}
            params={{ view, group, ...sortParams }}
          />
        </div>
        {selectedSeason && leader && selectedGroup ? (
          <>
            <div className="standings-controls">
              <ViewTabs
                local
                active={view}
                ariaLabel="Standings grouping"
                tabs={tabs}
              />
              {groups.length > 1 && (
                <ViewTabs
                  local
                  secondary
                  active={selectedGroup.label}
                  ariaLabel={view === "division" ? "Division" : "Conference"}
                  tabs={groups.map((item) => ({
                    id: item.label,
                    label: item.label.replace(/ (Conference|Division)$/, ""),
                    href: href(view, item.label),
                  }))}
                />
              )}
            </div>
            {requestedView !== view && (
              <p role="status">
                {labels[requestedView]} standings are unavailable for this
                season. Showing league standings.
              </p>
            )}
            <div className="standings-meta">
              <span>
                Regular season · {formatSnapshotDate(leader.snapshotDate)}
              </span>
              <span className="standings-key">
                {Object.entries(statusLabels).map(
                  ([code, text]) =>
                    codes.has(code) && (
                      <span key={code}>
                        <b data-status={code}>{code}</b> {text}
                      </span>
                    ),
                )}
              </span>
            </div>
            <StandingsTable
              label={view === "wildcard" ? selectedGroup.label + " playoff race" : selectedGroup.label}
              standings={selectedGroup.standings}
              defaultSortKey={activeSort}
              defaultDirection={direction}
              view={view}
              seasonId={selectedSeason.id}
              hasRace={hasRace}
            />
            <p className="standings-note">
              L10 covers up to ten games. Records show wins, losses and overtime
              losses. A dash means data is unavailable.
            </p>
          </>
        ) : (
          <p className="workspace-empty-state">
            No standings are available for this season.
          </p>
        )}
      </section>
      <NavigationComplete />
    </main>
  );
}
