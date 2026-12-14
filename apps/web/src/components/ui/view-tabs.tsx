"use client";

import { ContextLink as Link } from "@/components/ui/context-link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import type { WorkspaceWidth } from "@/components/ui/workspace-primitives";

export type ViewTab<T extends string = string> = {
  id: T;
  label: string;
  href: string;
  preservedSearchParameters?: string[];
};

export function ViewTabs<T extends string>({
  active,
  ariaLabel,
  tabs,
  local = false,
  secondary = false,
  width = "wide",
}: {
  active: T;
  ariaLabel: string;
  tabs: ViewTab<T>[];
  local?: boolean | ((target: URL) => boolean);
  secondary?: boolean;
  width?: WorkspaceWidth;
  label?: string;
}) {
  const navigationRef = useRef<HTMLElement>(null);
  const widthClass =
    width === "wide" ? "" : ` workspace-width-${width}`;

  useLayoutEffect(() => {
    keepActiveLinkVisible(navigationRef.current);
  }, [active]);

  useEffect(() => {
    navigationRef.current?.setAttribute("data-navigation-ready", "true");
  }, []);

  return (
    <nav
      ref={navigationRef}
      aria-label={ariaLabel}
      className={`workspace-scroll-nav${secondary ? " is-secondary" : ""}${widthClass}`}
    >
      {tabs.map((tab) => (
        <ViewTabLink local={local} key={tab.id} tab={tab} active={active === tab.id} />
      ))}
    </nav>
  );
}

function ViewTabLink<T extends string>({
  tab,
  local,
  active,
}: {
  tab: ViewTab<T>;
  local: boolean | ((target: URL) => boolean);
  active: boolean;
}) {
  return (
    <Link
      local={local}
      href={tab.href}
      aria-current={active ? "page" : undefined}
      data-preserved-search-parameters={
        tab.preservedSearchParameters?.join(" ")
      }
      prefetch={active ? false : undefined}
      navigation="tabs"
    >
      <span>{tab.label}</span>
    </Link>
  );
}

function keepActiveLinkVisible(navigation: HTMLElement | null) {
  const activeLink = navigation?.querySelector<HTMLElement>(
    'a[aria-current="page"]',
  );
  if (!navigation || !activeLink) return;

  const navigationRect = navigation.getBoundingClientRect();
  const activeRect = activeLink.getBoundingClientRect();
  if (
    activeRect.left >= navigationRect.left &&
    activeRect.right <= navigationRect.right
  ) {
    return;
  }

  navigation.scrollTo({
    left:
      navigation.scrollLeft +
      activeRect.left -
      navigationRect.left -
      (navigation.clientWidth - activeRect.width) / 2,
    behavior: "instant",
  });
}
