"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { SeasonPhase } from "@/contracts/season-phase";

export type TeamDirectory = {
  seasonId: number;
  latest: boolean;
  phase: SeasonPhase;
  page: ReactNode;
};

export const TabIntent = createContext<{
  open: (href: string, initialPage?: ReactNode) => void;
  remember: (directory: TeamDirectory | undefined) => void;
  rememberGame: (pathname: string, search: string, page: ReactNode, until: number) => void;
} | null>(null);

export type TabLocation = { pathname: string; search: string };
export const PendingTab = createContext<TabLocation | null>(null);

// Links used before a route commits must point back to the page being shown.
export function useDisplayedLocation(): TabLocation {
  const pathname = usePathname();
  const search = useSearchParams();
  return useContext(PendingTab) ?? { pathname, search: search.toString() };
}

export function matchesDirectory(directory: TeamDirectory, params: URLSearchParams) {
  const season = params.get("season");
  return !params.has("view") && directory.phase === (params.get("phase") ?? "regular") &&
    (season === null ? directory.latest : season === String(directory.seasonId));
}
