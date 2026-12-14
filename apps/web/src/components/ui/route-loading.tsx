import dynamic from "next/dynamic";

// Keep the loading header on the framework's dynamic script loading path.
const SiteHeader = dynamic(() =>
  import("@/components/shell/site-header").then((module) => module.SiteHeader),
);

export function RouteLoading() {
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
