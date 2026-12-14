import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

type ReadStats = {
  route: string;
  queries: number;
  cacheHits: number;
  cacheFills: number;
  sharedReads: number;
  maxPoolWaitMs: number;
  maxExecutionMs: number;
  maxQueued: number;
};

const reads = new AsyncLocalStorage<ReadStats>();

/** Only call with a fixed route template. Parallel query timings overlap. */
export async function withReadContext<T>(route: string, work: () => Promise<T>): Promise<T> {
  const stats: ReadStats = {
    route, queries: 0, cacheHits: 0, cacheFills: 0, sharedReads: 0,
    maxPoolWaitMs: 0, maxExecutionMs: 0, maxQueued: 0,
  };
  const start = performance.now();
  return reads.run(stats, async () => {
    const value = await work();
    if (process.env.NODE_ENV === "production" || process.env.SPORTSBALL_READ_TELEMETRY === "1") {
      console.info(JSON.stringify({
        event: "page-read", ...stats,
        durationMs: Math.round((performance.now() - start) * 10) / 10,
        recordedAt: new Date().toISOString(),
      }));
    }
    return value;
  });
}

export function readContext() {
  return reads.getStore();
}
