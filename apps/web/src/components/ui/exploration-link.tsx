"use client";
import { IntentLink as Link } from "@/components/ui/intent-link";
import { startTransition, useContext, type ComponentProps, type ReactNode } from "react";
import { TabIntent, useDisplayedLocation } from "@/components/shell/tab-intent";
import { preloadDestination } from "@/components/shell/navigation-metrics";
import { explorationHref, returnLabel, safeReturnPath } from "@/lib/exploration-context";
export default function ExplorationLink({
  href,
  initialPage,
  ...props
}: ComponentProps<typeof Link> & { initialPage?: ReactNode }) {
  const { pathname, search } = useDisplayedLocation();
  const intent = useContext(TabIntent);
  const destination = typeof href === "string" ? explorationHref(href, pathname, search) : href;
  return (
    <Link
      onPointerDown={initialPage ? event => {
        // A touch typically starts well before click. Only the build's
        // public scripts can start here. A cancelled gesture reads no game.
        if (event.isPrimary && event.button === 0 && event.currentTarget.origin === location.origin) {
          preloadDestination(event.currentTarget.pathname);
        }
      } : undefined}
      onNavigate={intent && typeof destination === "string" && destination.startsWith("/games/")
        ? () => startTransition(() => intent.open(destination, initialPage))
        : undefined}
      {...props}
      href={destination}
    />
  );
}
export function ReturnLink({ fallback }: { fallback?: string }) {
  const intent = useContext(TabIntent);
  const search = new URLSearchParams(useDisplayedLocation().search);
  const href = safeReturnPath(search.get("returnTo")) ?? fallback;
  if (!href) return null;
  return (
    <Link className="workspace-return-link" navigation="restore" href={href}
      onNavigate={intent && href.startsWith("/games") ? () => startTransition(() => intent.open(href)) : undefined}>
      ← Back to {returnLabel(href)}
    </Link>
  );
}
