import { Suspense, type ReactElement } from "react";
import { headers } from "next/headers";
import { readyWithin } from "@/lib/ready-within";
import dynamic from "next/dynamic";

// Keep the loading header on the framework's dynamic script loading path.
const SiteHeader = dynamic(() =>
  import("@/components/shell/site-header").then((module) => module.SiteHeader),
);

// Fast document requests should paint once. Committing a fallback for a
// short read can delay the resolved page by another 300 ms. Client-side
// navigation already has a progress indicator and keeps the old page usable.
export async function renderPage<T>(
  data: Promise<T>,
  view: (data: T) => ReactElement,
  documentWaitMs = 120,
) {
  const content = data.then(view);
  if ((await headers()).get("sec-fetch-dest") !== "document") return content;
  return (await readyWithin(content, documentWaitMs)) ?? (
    <Suspense fallback={<RouteLoading />}>{content}</Suspense>
  );
}

function RouteLoading() {
  return (
    <main
      className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10"
      aria-busy="true"
    >
      <SiteHeader />
      <p className="workspace-loading-status py-10" role="status">
        Loading page…
      </p>
    </main>
  );
}
