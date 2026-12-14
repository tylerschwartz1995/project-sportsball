"use client";

import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";
import { TabIntent, useDisplayedLocation } from "@/components/shell/tab-intent";
import type { SeasonSummary } from "@/contracts/season";
import type { StandingsEntry } from "@/contracts/standings";
import { TeamsPageView, type BrowseProps } from "./view";

// Register only resolved data. Rendering a preview never extends its lifetime.
export function TeamsBrowser({ directory }: { directory: BrowseProps }) {
  const intent = useContext(TabIntent);
  useEffect(() => {
    const { seasonId, seasons, phase, teams } = directory;
    intent?.remember(teams.length ? {
      seasonId, latest: seasons[0]?.id === seasonId, phase,
      page: <DirectoryPreview {...directory} />,
    } : undefined);
  }, [directory, intent]);
  return <TeamsPageView {...directory} />;
}

function DirectoryPreview(props: BrowseProps) {
  const { pathname, search } = useDisplayedLocation();
  const href = pathname + (search ? "?" + search : "");
  const fragment = useRef("");

  // The fresh directory replaces these elements. Carry a keyboard selection
  // or a division jump across that swap only if this destination won the race.
  useLayoutEffect(() => () => {
    const active = document.activeElement;
    const selector = active instanceof HTMLAnchorElement
      ? `a[href="${CSS.escape(active.getAttribute("href") ?? "")}"]`
      : active instanceof HTMLSelectElement ? "select[name=season]" : null;
    const hash = fragment.current;
    if (!selector && !hash) return;
    queueMicrotask(() => {
      if (location.pathname + location.search !== href) return;
      if (hash) history.replaceState(history.state, "", href + hash);
      if (selector && document.activeElement === document.body) {
        document.querySelector<HTMLElement>(`.teams-directory ${selector}`)?.focus({ preventScroll: true });
      }
    });
  }, [href]);

  return <TeamsPageView {...props} jump={{
    href,
    onClick(event) {
      if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const { hash } = event.currentTarget;
      fragment.current = hash;
      prepareScrollNavigation(href + hash, "results");
      document.getElementById(hash.slice(1))?.scrollIntoView();
    },
  }} />;
}

type Snapshot = { seasonId: number; seasons: SeasonSummary[]; standings: StandingsEntry[] };

// Convert and sort the verified rows only if Teams is actually opened.
function DirectoryFromStandings({ seasonId, seasons, standings }: Snapshot) {
  const teams = standings.map(row => ({
    nhlTeamId: row.nhlTeamId,
    name: row.teamName,
    abbreviation: row.teamAbbreviation,
    division: row.divisionName ?? row.conferenceName ?? "Other teams",
    conference: row.conferenceName,
    record: `${row.wins}–${row.losses}–${row.overtimeLosses}`,
  })).sort((a, b) => a.name.localeCompare(b.name));
  return <DirectoryPreview seasonId={seasonId} seasons={seasons} phase="regular" teams={teams} />;
}

export function useStandingsDirectory(
  seasonId: number | undefined,
  seasons: SeasonSummary[],
  standings: StandingsEntry[],
  matchesDirectory: boolean,
) {
  const intent = useContext(TabIntent);
  useEffect(() => {
    intent?.remember(seasonId && matchesDirectory ? {
      seasonId, latest: seasons[0]?.id === seasonId, phase: "regular",
      page: <DirectoryFromStandings seasonId={seasonId} seasons={seasons} standings={standings} />,
    } : undefined);
  }, [intent, matchesDirectory, seasonId, seasons, standings]);
}
