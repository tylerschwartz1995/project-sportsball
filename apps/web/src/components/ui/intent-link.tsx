"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { markLocalNavigation, preloadDestination } from "@/components/shell/navigation-metrics";
import {
  prepareScrollNavigation,
  type ScrollIntent,
} from "@/components/shell/scroll-navigation";

/** Dense tables prefetch on intent and share one navigation/scroll policy. */
export function IntentLink({
  prefetch,
  onFocus,
  onMouseEnter,
  onMouseLeave,
  onBlur,
  onClick,
  scroll,
  navigation,
  local = false,
  ...props
}: ComponentProps<typeof Link> & { navigation?: ScrollIntent; local?: boolean | ((target: URL) => boolean) }) {
  const [intent, setIntent] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, [props.href]);
  const request = () => {
    cancel();
    const href = props.href;
    if (local || prefetch === false || typeof href !== "string" || href === intent) return;
    // Passing over a row, scrolling on touch, or clicking immediately should
    // never race a prefetch for the same page.
    timer.current = setTimeout(() => {
      const target = new URL(href, location.href);
      if (target.origin !== location.origin) return;
      // A protected dynamic game prefetch can still be in flight when the
      // click starts a second read. Only warm the shared static chunks.
      if (/^\/games(?:\/\d+)?$/.test(target.pathname)) preloadDestination(target.pathname);
      else setIntent(href);
    }, 100);
  };
  return (
    <Link
      {...props}
      scroll={false}
      prefetch={!local && prefetch !== false && intent === props.href}
      onClick={(event) => {
        cancel();
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.currentTarget.target ||
          event.currentTarget.hasAttribute("download")
        )
          return;
        prepareScrollNavigation(
          event.currentTarget.href,
          navigation ?? (scroll === false ? "preserve" : undefined),
          event.currentTarget,
        );
        // Use only when the current page already has the complete data. Keep
        // real links for keyboard, copy, new-tab and no-JavaScript navigation.
        if (local && event.currentTarget.origin === location.origin &&
            event.currentTarget.pathname === location.pathname &&
            (local === true || local(new URL(event.currentTarget.href)))) {
          event.preventDefault();
          if (event.currentTarget.href !== location.href) {
            markLocalNavigation(new URL(event.currentTarget.href));
            history.pushState(null, "", event.currentTarget.href);
          }
        }
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) request();
        onFocus?.(event);
      }}
      onMouseEnter={(event) => {
        request();
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        cancel();
        onMouseLeave?.(event);
      }}
      onBlur={(event) => {
        cancel();
        onBlur?.(event);
      }}
    />
  );
}
