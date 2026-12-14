import { parseSeasonId } from "@/contracts/season";
import { parseSeasonPhase } from "@/contracts/season-phase";

export type SearchParams = { q?: string | string[]; season?: string | string[]; phase?: string | string[] };

export function parseSearch({ q, season, phase }: SearchParams) {
  return {
    term: typeof q === "string" ? q.trim().slice(0, 100) : "",
    season: parseSeasonId(typeof season === "string" ? season : null),
    phase: typeof phase === "string" ? parseSeasonPhase(phase) : undefined,
  };
}
