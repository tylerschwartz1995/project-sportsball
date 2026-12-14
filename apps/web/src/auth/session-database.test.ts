import { expect, it } from "vitest";
import { measureSession, SessionPool } from "./session-database";

it("reuses a bounded auth pool without preconnecting or relaxing TLS", async () => {
  const pool = new SessionPool("postgresql://sportsball_auth:example@ep-test-pooler.neon.tech/auth?sslmode=disable");
  try {
    expect(pool.totalCount).toBe(0);
    expect(pool.options).toMatchObject({
      max: 2, min: 0, idleTimeoutMillis: 60_000, allowExitOnIdle: true,
      ssl: { rejectUnauthorized: true }, sslnegotiation: "direct",
    });
    expect(pool.options.connectionString).not.toContain("sslmode");
    expect(await measureSession(async () => "denied")).toEqual({ result: "denied", timing: undefined });
  } finally {
    await pool.end();
  }
});

it.skipIf(process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS !== "1")(
  "attributes fresh, queued and reused checkouts to the caller across concurrent checks", async () => {
    const url = new URL(process.env.SPORTSBALL_WEB_DATABASE_URL ?? "");
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test") || url.search) {
      throw new Error("Expected an isolated local fixture database");
    }
    const pool = new SessionPool(url.href);
    async function read() {
      const client = await pool.connect();
      try { return (await client.query("SELECT 1 AS ok")).rows[0].ok; }
      finally { client.release(); }
    }
    try {
      const first = await measureSession(() => Promise.all([read(), read()]));
      expect(first).toMatchObject({ result: [1, 1], timing: { checkouts: 2, newConnections: 2 } });
      const [a, b] = await Promise.all([pool.connect(), pool.connect()]);
      const queued = measureSession(read);
      const waiting = pool.waitingCount;
      a.release();
      b.release(true);
      expect(waiting).toBe(1);
      const next = await measureSession(read);
      expect(await queued).toMatchObject({ result: 1, timing: { checkouts: 1, newConnections: 0 } });
      expect(next).toMatchObject({ result: 1, timing: { checkouts: 1, newConnections: 1 } });
      expect(next.timing?.heldMs).toBeGreaterThanOrEqual(0);
      expect(next.timing?.poolWaitMs).toBeGreaterThanOrEqual(0);
      expect(pool.idleCount).toBe(2);
      // The callback-based pool.query used during sign-in must also work.
      expect((await pool.query("SELECT 1 AS ok")).rows[0].ok).toBe(1);
    } finally {
      await pool.end();
    }
  },
);
