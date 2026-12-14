"use client";

import { useSearchParams } from "next/navigation";
import { parsePage, parsePageSize, parseSortDirection } from "@/lib/directory";

// Each log already has all the games in the selected season and phase.
// Use the same URL for the initial render, history traversal and local changes.
export function useGameLogOptions() {
  const params = useSearchParams();
  return {
    requestedPage: parsePage(params.get("page") ?? undefined),
    pageSize: parsePageSize(params.get("perPage") ?? undefined),
    sort: params.get("sort") ?? undefined,
    direction: parseSortDirection(params.get("direction") ?? undefined, "desc"),
  };
}
