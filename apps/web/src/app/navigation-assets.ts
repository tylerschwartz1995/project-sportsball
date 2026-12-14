import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let assets: Record<string, string[]> | undefined;

export function navigationAssets() {
  if (process.env.NODE_ENV !== "production") return {};
  if (!assets) {
    try {
      assets = JSON.parse(readFileSync(join(process.cwd(), "navigation-assets.generated.json"), "utf8"));
    } catch {
      // A missing optional build artifact must not block navigation.
      assets = {};
    }
  }
  return assets ?? {};
}
