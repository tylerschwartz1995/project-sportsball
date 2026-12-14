"use client";

import { startNavigation } from "@/components/shell/navigation-metrics";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { prepareScrollNavigation } from "@/components/shell/scroll-navigation";
import { preservePresentation } from "@/lib/filter-context";

export function useGetFormNavigation(local?: (target: URL) => boolean) {
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigate(form: HTMLFormElement, searchStarted?: number) {
    const action = form.getAttribute("action");
    const target = new URL(action || pathname, window.location.origin);
    const search = new URLSearchParams();
    for (const [name, value] of new FormData(form)) {
      if (typeof value === "string" && value !== "") {
        search.append(name, value);
      }
    }
    if (target.pathname === pathname) {
      preservePresentation(search, new URLSearchParams(window.location.search));
    }
    target.search = search.toString();

    const searching = searchStarted !== undefined;
    startNavigation(target, searching ? "search" : "filter", searchStarted);
    prepareScrollNavigation(`${target.pathname}${target.search}${target.hash}`, "preserve", form);
    startTransition(() => {
      const href = `${target.pathname}${target.search}${target.hash}`;
      if (target.pathname === pathname && target.pathname === location.pathname && local?.(target)) {
        if (location.href !== target.href) history.pushState(null, "", href);
        return;
      }
      // An early submission can supersede the initial trip to Search. Keep the
      // originating page in history and replace only subsequent search terms.
      if (searching && target.pathname === pathname) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    });
  }

  return { isPending, navigate };
}
