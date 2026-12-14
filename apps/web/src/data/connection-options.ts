import type { PoolConfig } from "pg";

/** Bound experiments per server instance. The separate auth pool stays fixed. */
export function webPoolMax(fallback = 2) {
  const value = Number(process.env.SPORTSBALL_WEB_POOL_MAX);
  return Number.isInteger(value) && value >= 1 && value <= 4 ? value : fallback;
}

// pg 8.22 supports direct TLS, ahead of the bundled @types/pg definitions.
type ConnectionOptions = PoolConfig & { sslnegotiation?: "direct" };

export function connectionOptions(value: string, hosted = process.env.VERCEL === "1"): ConnectionOptions {
  const url = new URL(value);
  const neon = url.hostname.endsWith(".neon.tech");
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Expected PostgreSQL URL");
  if (hosted && (!neon || url.username !== "sportsball_web" || !url.password)) throw new Error("Vercel requires Neon database credentials");
  if (neon) {
    const supported = new Set(["sslmode", "sslrootcert", "sslcert", "sslkey", "sslpassword", "uselibpqcompat", "channel_binding"]);
    if ([...url.searchParams.keys()].some(key => !supported.has(key))) throw new Error("Unsupported Neon connection option");
    // pg connection-string SSL parameters override its explicit ssl object.
    // Remove them and enforce certificate + hostname verification ourselves.
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("ssl") || key === "uselibpqcompat") url.searchParams.delete(key);
    }
  }
  return {
    connectionString: url.toString(),
    ...(neon ? { ssl: { rejectUnauthorized: true }, statement_timeout: undefined } : {}),
    // The Neon pooler accepts PostgreSQL ALPN. Start verified TLS on connect
    // and save the separate SSLRequest round trip on every new connection.
    ...(neon && url.hostname.split(".")[0].endsWith("-pooler") && { sslnegotiation: "direct" }),
    max: neon ? 2 : 10,
    connectionTimeoutMillis: neon ? 15_000 : 5_000,
    idleTimeoutMillis: neon ? 10_000 : 30_000,
    allowExitOnIdle: neon,
  };
}
