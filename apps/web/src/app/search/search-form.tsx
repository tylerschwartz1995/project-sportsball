"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useGetFormNavigation } from "@/components/ui/use-get-form-navigation";

export function SearchForm({ term, season, phase }: {
  term: string;
  season?: number;
  phase?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastIssued = useRef(term);
  const composing = useRef(false);
  const { isPending, navigate } = useGetFormNavigation();
  // A server-rendered field accepts typing before React attaches its listeners.
  // Recover that edit once without replaying later URL updates or IME input.
  const recoverEdit = useEffectEvent(() => {
    const field = input.current;
    if (field && field.value !== term && !composing.current) schedule(field);
  });
  useEffect(() => {
    recoverEdit();
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (input.current && input.current !== document.activeElement && lastIssued.current !== term) {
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

  function schedule({ form, value }: HTMLInputElement) {
    clearTimeout(timer.current);
    // Skip initial single characters, but clear older results immediately.
    const short = value.trim().length < 2;
    if (!form || (short && !lastIssued.current)) return;
    const started = performance.now();
    timer.current = setTimeout(() => submit(form, started), short ? 0 : 150);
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
          if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) schedule(event.currentTarget);
        }}
        onCompositionStart={() => {
          composing.current = true;
          clearTimeout(timer.current);
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          schedule(event.currentTarget);
        }}
      />
      <button type="submit">Search</button>
    </form>
  );
}
