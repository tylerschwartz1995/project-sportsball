import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient } from "pg";
import { connectionOptions } from "@/data/connection-options";

type Timing = { checkouts: number; newConnections: number; poolWaitMs: number; heldMs: number };
const checks = new AsyncLocalStorage<Timing>();

export async function measureSession<T>(check: () => Promise<T>) {
  const stats = { checkouts: 0, newConnections: 0, poolWaitMs: 0, heldMs: 0 };
  const result = await checks.run(stats, check);
  // The legacy identity provider doesn't use this pool. Missing isn't zero.
  const timing = stats.checkouts ? {
    ...stats, poolWaitMs: Math.round(stats.poolWaitMs * 10) / 10, heldMs: Math.round(stats.heldMs * 10) / 10,
  } : undefined;
  return { result, timing };
}

type Callback = Parameters<Pool["connect"]>[0];

export class SessionPool extends Pool {
  private readonly fresh = new WeakSet<PoolClient>();
  private readonly loans = new WeakMap<PoolClient, { stats: Timing; start: number }>();

  constructor(databaseUrl: string) {
    // Reuse at most two sockets across short reading pauses. No polling,
    // minimum pool size or cached session decisions. Neon can still suspend.
    super({ ...connectionOptions(databaseUrl, false), max: 2, idleTimeoutMillis: 60_000, allowExitOnIdle: true });
    this.on("error", () => console.warn("Authentication database connection failed"));
    this.on("connect", client => this.fresh.add(client));
    this.on("release", (_, client) => {
      this.fresh.delete(client);
      const loan = this.loans.get(client);
      if (!loan) return;
      loan.stats.heldMs += performance.now() - loan.start;
      this.loans.delete(client);
    });
  }

  // Better Auth's Postgres adapter awaits pool.connect(). Capture the caller
  // here because a queued checkout can be fulfilled by another request.
  override connect(): Promise<PoolClient>;
  override connect(callback: Callback): void;
  override connect(callback?: Callback) {
    if (callback) return super.connect(callback);
    const stats = checks.getStore();
    if (!stats) return super.connect();
    const start = performance.now();
    return super.connect().then(client => {
      const acquired = performance.now();
      stats.checkouts++;
      if (this.fresh.has(client)) stats.newConnections++;
      stats.poolWaitMs += acquired - start;
      this.loans.set(client, { stats, start: acquired });
      return client;
    });
  }
}
