"use client";
import { startTransition, Suspense, useContext } from "react";
import { IntentLink as Link } from "@/components/ui/intent-link";
import { TabIntent, useDisplayedLocation } from "./tab-intent";

import { ThemeToggle } from "@/components/shell/theme-toggle";

export type SiteSection =
  | "home"
  | "standings"
  | "games"
  | "teams"
  | "players"
  | "drafts"
  | "history"
  | "playoffs"
  | "analytics"
  | "search";

type SiteHeaderProps = {
  active?: SiteSection;
};

const links = [
  { id: "games", label: "Games", icon: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h2 M14 15h2" },
  { id: "standings", label: "Standings", icon: "M3 21h18 M5 17v-6h3v6z M11 17V3h3v14z M17 17V7h3v10z" },
  { id: "teams", label: "Teams", icon: "M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 11l3 3 5-5" },
  { id: "players", label: "Players", icon: "M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M4 21v-2q0-6 8-6t8 6v2" },
  { id: "search", label: "Search", icon: "M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M15 15l6 6" },
] as const;

export function SiteHeader(props: SiteHeaderProps) {
  return (
    <Suspense fallback={<HeaderContent {...props} />}>
      <SiteNavigation {...props} />
    </Suspense>
  );
}
function SiteNavigation(props: SiteHeaderProps) {
  const { pathname, search } = useDisplayedLocation();
  const section = pathname.split("/")[1];
  const active = props.active ?? links.find((link) => link.id === section)?.id;
  return <HeaderContent active={active} pathname={pathname} searchQuery={search} />;
}

function HeaderContent({ active, pathname, searchQuery = "" }: SiteHeaderProps & {
  pathname?: string;
  searchQuery?: string;
}) {
  const tabs = useContext(TabIntent);
  const search = new URLSearchParams(searchQuery);
  function destination(href: string) {
    if (href === pathname && searchQuery) return href + "?" + searchQuery;
    const params = new URLSearchParams();
    if (search.has("season")) params.set("season", search.get("season")!);
    if (search.has("phase")) params.set("phase", search.get("phase")!);
    return href + (params.size ? `?${params}` : "");
  }
  return (
    <header className="site-header">
      <div className="site-topbar">
        <Link href="/games" className="site-brand" aria-label="Sportsball home">
          <svg
            viewBox="0 0 28 28"
            width="28"
            height="28"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 20V13M14 20V5M23 20V9"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
          Sportsball
        </Link>
        <span className="site-sport">NHL</span>
      </div>
      <nav aria-label="Primary navigation" className="site-navigation">
        {links.map((link) => (
          <Link
            key={link.id}
            href={destination(`/${link.id}`)}
            onNavigate={tabs && (link.id === "teams" || link.id === "search" || link.id === "games") && pathname !== `/${link.id}`
              ? () => startTransition(() => tabs.open(destination(`/${link.id}`)))
              : undefined}
            navigation="top"
            prefetch={active === link.id ? false : undefined}
            aria-current={active === link.id ? "page" : undefined}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
              strokeLinejoin="round" aria-hidden="true">
              <path d={link.icon} />
            </svg>
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="site-utilities"><ThemeToggle compact /></div>
    </header>
  );
}
