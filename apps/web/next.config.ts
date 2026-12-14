import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";

// A tiny, build-local map lets a click begin downloading the destination's JS
// and CSS alongside the server response. Never load a different route's data.
// Next can change its manifest format, so hints are optional and tested in CI.
const assetFile = "navigation-assets.generated.json";
function writeNavigationAssets(distDir: string, projectDir: string) {
  const app = join(distDir, "server", "app");
  const routes: Record<string, string[]> = {};
  for (const file of readdirSync(app, { recursive: true })) {
    if (typeof file !== "string" || !file.endsWith(sep + "page_client-reference-manifest.js")) continue;
    const route = "/" + file.split(sep).slice(0, -1).join("/");
    if (!/^\/(games|players|teams|standings|search|analytics)(\/|$)/.test(route)) continue;
    try {
      const contents = readFileSync(join(app, file), "utf8");
      const assignment = /globalThis\.__RSC_MANIFEST\[[^\n]+?\]\s*=\s*(?=\{)/.exec(contents);
      if (!assignment) continue;
      const manifest: {
        entryJSFiles: Record<string, string[]>;
        entryCSSFiles: Record<string, { path: string }[]>;
      } = JSON.parse(contents.slice(assignment.index + assignment[0].length, contents.lastIndexOf("}") + 1));
      const page = Object.keys(manifest.entryJSFiles).find(name => name.endsWith("/src/app" + route + "/page"));
      if (!page) continue;
      const layout = page.slice(0, -(route + "/page").length) + "/layout";
      const files = (key: string) => [
        ...(manifest.entryJSFiles[key] ?? []),
        ...(manifest.entryCSSFiles[key] ?? []).map(entry => entry.path),
      ];
      const shared = new Set(files(layout));
      routes[route] = files(page)
        .filter(path => !shared.has(path) && /^static\/chunks\/[\w.-]+\.(js|css)$/.test(path));
    } catch {
      console.warn("No navigation asset hints for", route);
    }
  }
  writeFileSync(join(projectDir, assetFile), JSON.stringify(routes));
}

const nextConfig: NextConfig = {
  compiler: {
    async runAfterProductionCompile({ distDir, projectDir }) { writeNavigationAssets(distDir, projectDir); },
  },
  outputFileTracingIncludes: { "/*": ["./" + assetFile] },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};

export default function configure(phase: string) {
  // Turbopack traces files before the compiler hook runs. Give it an empty
  // artifact to trace even on the first build in a clean checkout.
  if (phase === PHASE_PRODUCTION_BUILD) writeFileSync(assetFile, "{}");
  return nextConfig;
}
