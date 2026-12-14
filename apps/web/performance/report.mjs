// A static, local report. No HTTP listener, telemetry service or app route.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { mergeRecords, readRecords, routes } from "./records.mjs";

function template(file) {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}

function save(path, contents) {
  const temporary = path + "." + randomUUID();
  writeFileSync(temporary, contents, { flag: "wx", mode: 0o600 });
  renameSync(temporary, path);
}

// Only normalized measurements go on disk. The most recent production window
// references saved rows by index so it can cross midnight without double counting.
export function updateReport(imports, { home = homedir(), checkedAt, limited = false } = {}) {
  const directory = join(home, ".sportsball", "performance");
  const history = join(directory, "history.jsonl");
  const prior = existsSync(history) ? readRecords(readFileSync(history, "utf8")) : [];
  const rows = mergeRecords(prior, ...imports);
  if (!rows.length) throw new Error("No measurements found. Run the benchmark or import a performance log.");

  let refresh;
  if (checkedAt) {
    const current = new Set(imports.flat());
    refresh = {
      checkedAt: new Date(checkedAt).toISOString(), limited,
      indices: rows.flatMap((row, i) => current.has(row) && row.source === "production" ? [i] : []),
    };
  }
  const script = template("./dashboard.js");
  const digest = createHash("sha256").update(script).digest("base64");
  const data = JSON.stringify({ rows, routes, refresh }).replaceAll("<", "\\u003c");
  const html = template("./dashboard.html")
    .replace("SCRIPT_DIGEST", digest)
    .replace("/* STYLE */", () => template("./dashboard.css"))
    .replace("/* DATA */", () => data)
    .replace("/* SCRIPT */", () => script);

  mkdirSync(directory, { recursive: true, mode: 0o700 });
  save(history, rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const report = join(directory, "index.html");
  save(report, html);
  return { added: rows.length - prior.length, total: rows.length, report };
}

if (import.meta.main) {
  const { positionals: paths, values } = parseArgs({
    allowPositionals: true,
    options: { production: { type: "boolean" } },
  });
  const latest = "test-results/performance.jsonl";
  if (!paths.length && values.production) throw new Error("Provide a production export file or - for stdin.");
  if (!paths.length && existsSync(latest)) paths.push(latest);
  const imports = paths.map(path => readRecords(readFileSync(path === "-" ? 0 : path, "utf8"), values.production));
  if (imports.some(batch => batch.length === 0)) console.warn("An input contained no recognized measurements.");
  const { added, total, report } = updateReport(imports);
  console.log(`${added} new measurements · ${total} total\n${report}`);
}
