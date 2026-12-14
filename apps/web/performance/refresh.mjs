// The Mac launcher handles user prompts. This process reads logs only after a
// local identity check. Neither raw output nor credentials reach the report.
import { spawnSync } from "node:child_process";
import { readRecords } from "./records.mjs";
import { updateReport } from "./report.mjs";

const project = "sportsball";
const domain = "sportsball-iota.vercel.app";
const limit = 500;
const minutes = 55;
export const cliPackage = "vercel@59.15.1";

function resolveCli() {
  // npm caches this exact CLI at installation. Resolve it outside the checkout
  // without installing packages or running arbitrary project scripts on launch.
  const path = spawnSync("npx", ["--offline", "--yes", "--package=" + cliPackage, "--", "/usr/bin/which", "vercel"],
    { encoding: "utf8", timeout: 10_000 }).stdout?.trim();
  if (!path?.startsWith("/") || !path.endsWith("/vercel")) throw new Error("CLI unavailable");
  return args => spawnSync(path, args, {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    timeout: args[0] === "login" ? 240_000 : 30_000,
    env: { ...process.env, VERCEL_TELEMETRY_DISABLED: "1" },
  });
}

// Exit codes are also handled by the native launcher's dialogs.
export const status = { ok: 0, signIn: 10, failed: 11, noData: 12, wrongProject: 13 };

export function refresh({ scope, login = false, run, home, now = Date.now }) {
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(scope ?? "")) return status.wrongProject;
  try {
    run ??= resolveCli();
    if (login && run(["login"]).status !== 0) return status.failed;
    const who = run(["whoami", "--format=json", "--non-interactive"]);
    const identity = JSON.parse(who.stdout);
    if (identity?.loggedIn === false) return status.signIn;
    if (who.status !== 0 || !identity?.username) return status.failed;
    const named = ["--scope", scope, "--non-interactive"];
    const inspection = run(["project", "inspect", project, "--json", ...named]);
    if (inspection.status !== 0) return status.failed;
    const target = JSON.parse(inspection.stdout);
    if (target?.owner?.slug !== scope || target.name !== project || !/^prj_[a-zA-Z0-9]+$/.test(target.id)) {
      return status.wrongProject;
    }
    const checkedAt = now();
    const result = run(["logs", "--deployment", domain, "--project", target.id, ...named, "--environment", "production",
      "--since", minutes + "m", "--limit", String(limit), "--json"]);
    if (result.status !== 0) return status.failed;
    const lines = result.stdout.split("\n").filter(line => line.trim());
    // Partial, malformed or failed responses must never overwrite saved data.
    const events = lines.map(line => JSON.parse(line));
    if (events.some(event => event?.projectId && event.projectId !== target.id)) return status.wrongProject;
    if (events.some(e => !e || typeof e !== "object" || e.error || e.type === "deployment_error")) {
      return status.failed;
    }
    const rows = readRecords(JSON.stringify(events), true).filter(row => {
      const recorded = Date.parse(row.recordedAt);
      return recorded >= checkedAt - minutes * 60_000 && recorded <= checkedAt;
    });
    if (!rows.length) return status.noData;
    updateReport([rows], { home, checkedAt, limited: lines.length >= limit });
    return status.ok;
  } catch {
    // Never echo CLI diagnostics, login responses, or log text.
    return status.failed;
  }
}

if (import.meta.main) {
  process.exitCode = refresh({ scope: process.argv[2], login: process.argv[3] === "--login" });
}
