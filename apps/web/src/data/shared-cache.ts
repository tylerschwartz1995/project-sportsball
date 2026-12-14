import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { unstable_cache } from "next/cache";
import { readContext } from "./read-context";

const invocations = new AsyncLocalStorage<string>();

/** Adapter for existing reference-data cache declarations. */
export function trackedCache<Args extends unknown[], Value>(
  loader: (...args: Args) => Promise<Value>, keys: string[],
  options: { revalidate: number; tags?: string[] },
) {
  return sharedRead(keys.join(":"), loader, options.revalidate, options.tags);
}

/** Short-lived shared reads; hits include stale values served during revalidation. */
export function sharedRead<Args extends unknown[], Value>(
  name: string,
  loader: (...args: Args) => Promise<Value>,
  seconds = 300,
  tags: string[] = [],
): (...args: Args) => Promise<Value> {
  // Coalesce concurrent cache fills without retaining values or changing freshness.
  const pending = new Map<string, Promise<Value>>();
  const cached = unstable_cache(async (...args: Args) => ({
    value: await loader(...args),
    generatedBy: invocations.getStore(),
  }), [name, "envelope-v3"], { revalidate: seconds, tags: ["ingestion", ...tags] });
  async function read(...args: Args): Promise<Value> {
    const startedAt = Date.now();
    const id = randomUUID();
    const result = await invocations.run(id, () => cached(...args));
    const status = result.generatedBy === id ? "fill" : "hit";
    const stats = readContext();
    if (stats) stats[status === "fill" ? "cacheFills" : "cacheHits"]++;
    if (process.env.SPORTSBALL_READ_TELEMETRY === "1") {
      console.info(JSON.stringify({ event: "data-cache-read", name,
        status,
        durationMs: Date.now() - startedAt, route: readContext()?.route,
      }));
    }
    return result.value;
  }
  return (...args) => {
    const key = JSON.stringify(args);
    const existing = pending.get(key);
    if (existing) {
      const stats = readContext();
      if (stats) stats.sharedReads++;
      return existing;
    }
    const request = read(...args).finally(() => { pending.delete(key); });
    pending.set(key, request);
    return request;
  };
}
