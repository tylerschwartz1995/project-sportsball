"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Pagination } from "@/components/ui/pagination";
import { startNavigation } from "@/components/shell/navigation-metrics";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";
import { resolveUrlChoice } from "@/lib/shareable-state";
import { teamLinePage, type TeamLine } from "@/lib/team-lines";
import { TeamLinesTable } from "@/features/teams/team-lines-table";

const minimumOptions = ["0", "10", "30", "60", "100", "300", "500"] as const;

const lineTypes = ["forwards", "defense"] as const;

export function TeamLinesSelector({ forwards, defense, seasonId }: {
  forwards: TeamLine[];
  defense: TeamLine[];
  seasonId: number;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const type = resolveUrlChoice(params.get("lineType"), lineTypes, "forwards");
  const minimum = resolveUrlChoice(params.get("lineMinimum"), minimumOptions, "0");
  const source = type === "forwards" ? forwards : defense;
  const page = teamLinePage(source, Number(minimum), params);
  function update(changes: Record<string, string>) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(changes)) url.searchParams.set(key, value);
    url.searchParams.delete("linePage");
    url.hash = "";
    startNavigation(url, "filter");
    prepareScrollNavigation(url.href, "preserve");
    history.pushState(null, "", url);
  }
  return <div>
    <div className="mobile-detail-filters mb-5 flex flex-wrap gap-4">
    <label className="flex w-full max-w-xs flex-col gap-2 font-medium">
      Line Type
      <select value={type} onChange={event => update({ lineType: event.target.value })}>
        <option value="forwards">Forward Lines</option>
        <option value="defense">Defensive Pairings</option>
      </select>
    </label>
    <label className="flex w-full max-w-xs flex-col gap-2 font-medium">
      Minimum Ice Time
      <select value={minimum} onChange={event => update({ lineMinimum: event.target.value })}>
        {minimumOptions.map(value => <option key={value} value={value}>{value === "0" ? "No minimum" : `${value} minutes`}</option>)}
      </select>
    </label>
    </div>
    <p role="status" className="mb-3 text-sm tabular-nums text-[var(--muted)]">
      {page.totalItems > 0 && <>Showing {page.firstItem}–{page.lastItem} of {page.totalItems} combinations.</>}
      {source.length === 500 && " Includes up to 500 recorded combinations."}
    </p>
    <TeamLinesTable
      title={type === "forwards" ? "Forward Lines" : "Defensive Pairings"}
      rows={page.items}
      seasonId={seasonId}
      sort={page.sort}
      direction={page.direction}
      onSortChange={(lineSort, lineDirection) => update({ lineSort, lineDirection })}
    />
    <Pagination
      path={path}
      params={Object.fromEntries(params)}
      currentPage={page.currentPage}
      totalPages={page.totalPages}
      scrollTarget="team-lines"
      localPageKey="linePage"
    />
  </div>;
}
