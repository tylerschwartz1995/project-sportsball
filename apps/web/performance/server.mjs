import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { createAuthFixture } from "../e2e/auth-provider.mjs";

export const fixture = process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS === "1";
const events = new Set([
  "database-query", "slow-database-query", "database-query-error", "database-pool-error",
  "data-cache-read", "page-read", "session-check",
]);

function localDatabase() {
  const database = new URL(process.env.SPORTSBALL_WEB_DATABASE_URL ?? "postgresql://localhost");
  if (!["postgresql:", "postgres:"].includes(database.protocol) ||
      !["localhost", "127.0.0.1"].includes(database.hostname) || database.search ||
      (fixture ? !database.pathname.endsWith("_test") :
        process.env.SPORTSBALL_RUN_WEB_DATABASE_TESTS !== "1" || database.pathname !== "/sportsball")) {
    throw new Error("Choose a local fixture or archive database as described in the web README.");
  }
  return database.href;
}

async function listen(server) {
  server.listen(0, "localhost");
  await once(server, "listening");
  return server.address().port;
}

// Only a local production build. Separate data cache, bounded pool, no host
// secrets or environment files. The synthetic suite also exercises auth.
export async function withServer(poolMax, record, work, { passkeys = false } = {}) {
  const database = localDatabase();
  if (passkeys) {
    if (!fixture) throw new Error("Passkey measurements require an isolated fixture database");
    await import("../e2e/setup-auth.mjs");
  }
  const directory = mkdtempSync(join(tmpdir(), "sportsball-test-"));
  const provider = fixture ? createAuthFixture() : undefined;
  const refreshToken = fixture ? randomUUID() : undefined;
  let server;
  try {
    symlinkSync(resolve("node_modules"), join(directory, "node_modules"), "dir");
    for (const path of ["public", "next.config.ts", "navigation-assets.generated.json", "package.json", ".next"]) {
      cpSync(path, join(directory, path), {
        recursive: true,
        verbatimSymlinks: true,
        filter: file => !/^\.next\/(dev|cache|trace|diagnostics|build)(\/|$)/.test(file),
      });
    }
    const authPort = provider ? await listen(provider) : undefined;
    const temporary = createServer();
    const port = await listen(temporary);
    await new Promise(resolve => temporary.close(resolve));
    const origin = `http://localhost:${port}`;
    server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start",
      "--hostname", "localhost", "--port", String(port)], {
      cwd: directory,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        SPORTSBALL_WEB_DATABASE_URL: database,
        SPORTSBALL_READ_TELEMETRY: "1",
        SPORTSBALL_WEB_POOL_MAX: String(poolMax),
        ...(fixture && {
          SPORTSBALL_PRIVATE_ACCESS: "true",
          SPORTSBALL_RUN_WEB_FIXTURE_TESTS: "1",
          SPORTSBALL_ALLOWED_EMAILS: "one@example.com,two@example.com",
          NEON_AUTH_BASE_URL: `http://localhost:${authPort}`,
          NEON_AUTH_COOKIE_SECRET: "fixture-only-secret-at-least-32-characters",
          SPORTSBALL_AUTH_ORIGIN: origin,
          SPORTSBALL_REVALIDATION_TOKEN: refreshToken,
        }),
        ...(passkeys && {
          SPORTSBALL_PASSKEYS_ENABLED: "true",
          SPORTSBALL_AUTH_DATABASE_URL: database,
          SPORTSBALL_AUTH_SECRET: randomUUID(),
        }),
      },
    });
    for (const input of [server.stdout, server.stderr]) {
      createInterface({ input }).on("line", line => {
        if (line.startsWith("{")) {
          try {
            const entry = JSON.parse(line);
            if (events.has(entry.event)) record(entry);
          } catch {
            // Framework diagnostics can also begin with punctuation.
          }
        } else if (input === server.stderr) console.error(line);
      });
    }
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null || i === 149) throw new Error("Could not start isolated server");
      if (await fetch(origin + "/login").then(r => r.ok, () => false)) break;
      await delay(100);
    }
    return await work(origin, refreshToken);
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, "exit");
      server.kill();
      await stopped;
    }
    provider?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}
