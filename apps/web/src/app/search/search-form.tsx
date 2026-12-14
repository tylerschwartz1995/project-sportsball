"use client";

import { useEffect, useRef } from "react";
import { useGetFormNavigation } from "@/components/ui/use-get-form-navigation";

export function SearchForm({ term, season, phase }: {
  term: string;
  season?: number;
  phase?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastIssued = useRef(term);
  const { isPending, navigate } = useGetFormNavigation();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) {
      input.current.value = term;
      lastIssued.current = term;
    }
  }, [term]);

  function submit(form: HTMLFormElement, started: number) {
    clearTimeout(timer.current);
    const value = input.current?.value.trim() ?? "";
    if (value === lastIssued.current) return;
    lastIssued.current = value;
    navigate(form, started);
  }

  return (
    <form
      action="/search" method="get" role="search" className="directory-search-form"
      aria-busy={isPending || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget, performance.now());
      }}
    >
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
          const { form, value } = event.currentTarget;
          // A single initial character has no matches. Still clear older results
          // immediately when deleting a query, even while it is in flight.
          if (!form || (event.nativeEvent as InputEvent).isComposing) return;
          const short = value.trim().length < 2;
          if (short && !lastIssued.current) return;
          const started = performance.now();
          timer.current = setTimeout(() => submit(form, started), short ? 0 : 150);
        }}
        onCompositionEnd={(event) => {
          const form = event.currentTarget.form;
          const started = performance.now();
          clearTimeout(timer.current);
          if (form) timer.current = setTimeout(() => submit(form, started), 150);
        }}
      />
      <button type="submit">Search</button>
    </form>
  );
}
