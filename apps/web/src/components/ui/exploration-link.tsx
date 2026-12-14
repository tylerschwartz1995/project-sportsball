"use client";
import { IntentLink as Link } from "@/components/ui/intent-link";
import { useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { useDisplayedLocation } from "@/components/shell/tab-intent";
import { explorationHref, returnLabel, safeReturnPath } from "@/lib/exploration-context";
export default function ExplorationLink({
  href,
  ...props
}: ComponentProps<typeof Link>) {
  const { pathname, search } = useDisplayedLocation();
  return (
    <Link
      {...props}
      href={
        typeof href === "string"
          ? explorationHref(href, pathname, search)
          : href
      }
    />
  );
}
export function ReturnLink({ fallback }: { fallback?: string }) {
  const search = useSearchParams();
  const href = safeReturnPath(search.get("returnTo")) ?? fallback;
  if (!href) return null;
  return (
    <Link className="workspace-return-link" navigation="restore" href={href}>
      ← Back to {returnLabel(href)}
    </Link>
  );
}
