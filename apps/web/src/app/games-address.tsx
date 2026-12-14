"use client";

import { useEffect } from "react";

export function GamesAddress({ query }: { query: string }) {
  useEffect(() => {
    // The parent router subscribes to history after its children's effects.
    // Let it observe the change so links, scroll and timings use /games too.
    const frame = requestAnimationFrame(() => {
      if (location.pathname === "/") {
        history.replaceState(null, "", "/games" + (query ? "?" + query : "") + location.hash);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [query]);
  return null;
}
