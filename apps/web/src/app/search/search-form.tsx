"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";

export function SearchForm({ term, season, phase }: {
  term: string;
  season?: number;
  phase?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = term;
  }, [term]);

  return (
    <Form action="/search" prefetch={false} role="search" className="directory-search-form" replace scroll={false}
      onSubmit={() => clearTimeout(timer.current)}>
      {season && <input type="hidden" name="season" value={season} />}
      {phase && <input type="hidden" name="phase" value={phase} />}
      <input
        ref={input}
        aria-label="Search teams and players"
        aria-describedby="search-help"
        type="search"
        name="q"
        autoComplete="off"
        defaultValue={term}
        maxLength={100}
        placeholder="Player, team or code"
        onChange={(event) => {
          clearTimeout(timer.current);
          const form = event.currentTarget.form;
          timer.current = setTimeout(() => form?.requestSubmit(), 300);
        }}
      />
      <button type="submit">Search</button>
    </Form>
  );
}
