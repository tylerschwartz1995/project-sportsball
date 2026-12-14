import type { Metadata } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { headers } from "next/headers";
import { RouteLoading } from "@/components/ui/route-loading";
import { NavigationMetrics } from "@/components/shell/navigation-metrics";
import { ScrollNavigation } from "@/components/shell/scroll-navigation";
import { WebVitals } from "@/components/shell/web-vitals";
import "@/styles/index.css";
import { privateAccessRequired } from "@/auth/access";
import { passkeysEnabled } from "@/auth/passkeys";
import { SignOut } from "@/auth/sign-out";
import { navigationAssets } from "./navigation-assets";

const themeBootstrap = `
(function () {
  try {
    var stored = localStorage.getItem("sportsball-theme");
    var theme = stored === "light" || stored === "dark"
      ? stored
      : "light";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch (_) {
    document.documentElement.dataset.theme = "light";
    document.documentElement.style.colorScheme = "light";
  }
})();
`;

export const metadata: Metadata = {
  applicationName: "Sportsball",
  appleWebApp: {
    capable: true,
    title: "Sportsball",
    statusBarStyle: "default",
  },
  // Next emits the standard mobile-web-app-capable tag; retain older iOS support.
  other: { "apple-mobile-web-app-capable": "yes" },
  title: {
    default: "Sportsball",
    template: "%s | Sportsball",
  },
  description:
    "Current and historical NHL statistics, results, and advanced analytics.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <WebVitals />
        <NavigationMetrics assets={navigationAssets()} />
        <ScrollNavigation />
        <a className="workspace-skip-link" href="#main-content">
          Skip to Main Content
        </a>
        <Script
          id="sportsball-theme-bootstrap"
          nonce={nonce}
          strategy="beforeInteractive"
        >
          {themeBootstrap}
        </Script>
        <div id="main-content" tabIndex={-1}>
          {/* A single persistent boundary streams the initial shell and keeps the
              existing page interactive during fast client transitions. */}
          <Suspense fallback={<RouteLoading />}>
            {children}
          </Suspense>
        </div>
        {privateAccessRequired() && (
          <div className="px-4 py-4 text-right text-sm text-[var(--muted)] sm:px-8">
            <SignOut passkeys={passkeysEnabled()} />
          </div>
        )}
      </body>
    </html>
  );
}
