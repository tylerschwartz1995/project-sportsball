// Compare two people opening independent, uncached pages on a local archive.
// Repeat with empty per-server caches and rotate the order to limit warmup bias.
import assert from "node:assert/strict";
import { fixture, withServer } from "./server.mjs";

if (fixture) throw new Error("Pool comparisons require the populated local archive.");

const samples = new Map();
const cases = [
  ["/games?season=20252026&date=2025-10-07", "/teams?season=20252026&view=basic"],
  ["/teams/10?season=20242025", "/players/8478402?season=20242025"],
  ["/games/2025020003?view=box-score", "/analytics?season=20252026&type=skaters"],
];
const percentile = (values, p) => values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1];

for (let round = 0; round < 4; round++) {
  for (let index = 0; index < 4; index++) {
    const max = 1 + ((round + index) % 4);
    if (!samples.has(max)) samples.set(max, { waits: [], pages: [], reads: [] });
    const { waits, pages, reads } = samples.get(max);
    const records = [];
    await withServer(max, event => records.push(event), async origin => {
      for (const pair of cases) {
        await Promise.all(pair.map(async path => {
          const start = performance.now();
          const response = await fetch(origin + path);
          assert.equal(response.status, 200);
          const body = await response.text();
          assert.match(body, /data-scroll-content-ready/);
          pages.push(performance.now() - start);
        }));
      }
    });
    for (const row of records) {
      if (row.event === "page-read") reads.push(row.durationMs);
      if (row.fingerprint) waits.push(row.poolWaitMs);
      assert.ok(!row.event.endsWith("-error"), "Database error");
    }
    assert.ok(records.some(row => row.fingerprint), "No query measurements");
  }
}

console.table(Array.from(samples, ([connections, { waits, pages, reads }]) => ({
  connections, pages: pages.length,
  "page p50 ms": Math.round(percentile(pages, 0.5)),
  "page p95 ms": Math.round(percentile(pages, 0.95)),
  "loader p95 ms": percentile(reads, 0.95),
  "pool wait p95 ms": percentile(waits, 0.95),
})));
