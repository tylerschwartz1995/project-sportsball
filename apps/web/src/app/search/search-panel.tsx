"use client";

import type { ReactNode } from "react";
import { SiteHeader } from "@/components/shell/site-header";
import { useDisplayedLocation } from "@/components/shell/tab-intent";
import { parseSearch } from "./params";
import { SearchForm } from "./search-form";

// Keep the same input mounted while the route resolves, including when the
// visitor starts typing or submits before the first response arrives.
export function SearchPanel({ children }: { children: ReactNode }) {
  const params = new URLSearchParams(useDisplayedLocation().search);
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key)! : undefined;
  const { term, season, phase } = parseSearch({ q: single("q"), season: single("season"), phase: single("phase") });

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
      <SiteHeader active="search" />
      <section className="directory-search py-10">
        <h1>Search</h1>
        <SearchForm term={term} season={season ?? undefined} phase={phase} />
        <p id="search-help">Search teams and players across all seasons. Enter at least two characters.</p>
        {children}
      </section>
    </main>
  );
}
