# Web performance

## Open the private dashboard

Open `~/.sportsball/performance/index.html` in a browser. On macOS use
`open ~/.sportsball/performance/index.html`. The file works offline. It has no
website route, public asset, read API or hosting service. The report includes
the measurements it displays. Keep it in the local account.

Select a source, run or UTC day, comparison and device. Change **Measurement**
to inspect search, page loads, background requests, HTML size, connection waits,
session checks or other recorded timings. Sort the tables by a column heading.
The trend shows up to twelve runs. Each comparison uses the same source,
device and measurement. Missing observations appear as a dash.

- **Local archive** measures the populated PostgreSQL database without a hosted
  session. It is useful for spotting expensive queries and large pages.
- **Signed-in fixture** runs against a small, repeatable dataset with the real
  session-checking code and a local test identity provider. It verifies access
  checks and cache refresh without a hosted account.
- **Production logs** shows imported observations only. Select **All devices**
  for server measurements. A log window containing only slow SQL calls can
  identify waiting or expensive work. It cannot establish typical page speed.

The report is a snapshot. Run the reporting command again after a benchmark or
log import and reload the file. It saves a normalized `history.jsonl` next to
the report and deduplicates matching observations across overlapping windows.
Only known routes, labels, dates and numeric measurements are retained. The
report omits SQL text, search terms, entity IDs, request IDs, cookies and
account details. Raw hosting exports may contain sensitive information. Keep
them out of Git and the public directory.

## Run locally

Use Node 24 from the repository root. Install the web dependencies, run the
production build and install Chromium as described in the
[web README](../apps/web/README.md). Rebuild after application changes.
Development compilation makes a poor baseline for user latency.

### Signed-in check used by CI

Prepare the [disposable fixture](repository-structure.md#reproducible-database-checks)
once, including the descriptive analytics step. Then run the following.

```bash
SPORTSBALL_RUN_WEB_FIXTURE_TESTS=1 \
SPORTSBALL_WEB_DATABASE_URL=postgresql://sportsball:sportsball@localhost:5432/sportsball_web_test \
  npm run performance:benchmark --prefix apps/web
npm run performance:report --prefix apps/web
```

### Populated local archive

Use the normal local archive with the 2025–26 games and analytics loaded.
This benchmark uses read-only queries. Run the pool comparison separately
on an otherwise quiet machine.

```bash
(
  unset SPORTSBALL_RUN_WEB_FIXTURE_TESTS
  export SPORTSBALL_WEB_DATABASE_URL=postgresql://sportsball:sportsball@localhost:5432/sportsball
  export SPORTSBALL_RUN_WEB_DATABASE_TESTS=1
  npm run performance:benchmark --prefix apps/web &&
  npm run performance:report --prefix apps/web &&
  npm run performance:pool --prefix apps/web
)
```

The benchmark checks for a loopback database, copies the production build
into a temporary directory, and runs an isolated loopback server with a fresh
data cache. It blocks external browser requests. The temporary refresh secret
and test provider exist only for the fixture. The benchmark writes
`apps/web/test-results/performance.jsonl`. Import it before another browser
test clears that directory. You can also pass one or more absolute paths to
saved runs after `npm run performance:report --prefix apps/web --`.

### Bring in an existing production log window

Log import is manual. No subscription, hosted dashboard, production polling
or database write is required. For an existing export use the following.

```bash
npm run performance:report --prefix apps/web -- --production /absolute/path/to/export.jsonl
```

When the Vercel CLI is already authenticated for the project, pipe a bounded
window directly to the importer to avoid keeping raw logs on disk.

```bash
vercel logs --project sportsball --scope tylerschwartz1995s-projects \
  --environment production --since 55m --limit 500 --json --non-interactive |
  npm run performance:report --prefix apps/web -- --production -
```

Check the count and date after importing. Log availability, sampling and
truncation affect the result. Compare windows with similar traffic and release
versions. The dashboard groups production events by UTC date, so a release day
can contain both versions. Production performance changes require measurements
from the deployed version.

## What the checks measure

`PAGE_CONTENT` starts at document navigation. `NAV_CONTENT` starts at a link,
filter or history action. `SEARCH_CONTENT` starts with the last input and
includes the typing delay. Each ends after the resolved primary content mounts
and two animation frames run. The game measurement waits for the selected
panel, even when the score or matchup appears first. Optional charts and images
can finish later. The browser also exposes `sportsball-document-content` and
`sportsball-navigation-content` in its Performance timeline.

The response and rendering breakdown appears only when a completed response
can be matched. A local sort, cached navigation or still-streaming response may
lack that split. Server data timings, database calls and authentication can
overlap. Adding their percentiles would misrepresent end-to-end latency.
See [web query layer](web-query-layer.md) for logging, caching and configuration.

### Regression checks

The Web application job runs three fresh Chromium contexts at each size against
one two-connection server. The first desktop journey starts with an empty
application cache. Mobile uses a warm server, a 390 × 844 viewport, fourfold
CPU slowdown, 120 ms network latency and a 500 kB/s download limit. Each
destination has its own median budget. These checks catch major regressions.
With three samples, p95 is the slowest sample.

| Time to primary content | Desktop | Simulated mobile |
| --- | ---: | ---: |
| In-app navigation | 250 ms | 475 ms |
| Search including typing delay | 450 ms | 750 ms |
| Initial document | 1,000 ms | 3,000 ms |

The suite also checks the following.

- Each measured document opens with zero automatic route requests, at most
  2,300 elements and at most 85,000 compressed HTML bytes.
- Cold SQL limits are specific to each step in
  [the benchmark](../apps/web/performance/benchmark.mjs). Repeat visits reuse
  cached results. A submitted name search uses one SQL call. Changing the
  workload filter reuses the ranking. A median typing delay of at least 100 ms
  and below 290 ms catches both unbounded typing requests and the old delay.
- Loader waits must stay below 500 ms with at most two queued requests.
  The test requires SQL, cache and session observations. Database errors and
  uncaught page errors fail the check.
- A signed-in fixture opens an upcoming game twice. An invalid ingestion token
  leaves an archived entry intact. An authorized refresh expires it, and the
  next repeat reuses the refreshed result.
- A populated archive also verifies that the second page of 50 team lines
  needs no route or SQL request. Smoke tests cover local standings changes,
  history navigation, private access and the dashboard's offline behavior.
- Production builds must include the selected route's static asset map and
  trace it into the server package. Recheck the manifest parser when upgrading
  Next.js. The app can still navigate without those optional hints.

## December 2026 local comparison

The same machine and archive were used for the original production build
(`99cf12e`) and the optimized build. These are local medians in milliseconds.
Search on the original build was measured from the last input to results
appearing plus two frames. The other navigation measurements use the app's
content markers. The mobile numbers include the network and CPU simulation.

| Action | Desktop before | Desktop after | Mobile before | Mobile after |
| --- | ---: | ---: | ---: | ---: |
| Open a finished game | 330 | 56 | 495 | 249 |
| Open a team profile | 324 | 24 | 467 | 220 |
| Open a player profile | 324 | 24 | 472 | 219 |
| Type a search and see results | 332 | 186 | 462 | 311 |
| Open Standings | 33 | 35 | 129 | 302 |
| Open Teams | 23 | 25 | 57 | 222 |
| Open Players | 24 | 32 | 51 | 218 |
| Open the Search tab | 23 | 23 | 27 | 178 |

Some top-level mobile links took longer after idle time. Previously the browser
had fetched those destinations before the click. On desktop the Games, team
lines and analytics documents triggered 12, 12 and 15 automatic route requests
respectively. All three fell to zero. A deliberate hover or keyboard focus can
still prepare a link. Selecting it starts the asset and data requests together.
The full team lines page fell from about 7,507 elements and 46.4 kB of compressed
HTML to 1,140 elements and 27.5 kB while retaining full-sample filtering and sorting.

A five-goal game previously returned 348 events and 543 participants. The
scoring view now reads eight events including period markers and 13 credits.
Across 112 games the reduced read returned 1,100 events instead of 33,567 and
1,754 participants instead of 54,296. Checks compared scoring, Game Flow, team
totals and player results. Archive comparisons also covered season records,
rosters, career history, player directories, leaderboards and search results.

The final schedule comparison covered 1,052 schedules and 57,150 game entries.
The median regular-season query took 5.4 ms, down from 8.2 ms. The calendar
and season choices together took 2.1 ms, down from 5.3 ms. A cold Games
document including background work used two SQL calls, down from seven.
The preview query matched the previous output across 264 games. In a separate
66-game sample with 25 ms of simulated database delay per call and two
connections, the median matchup lookup fell from 58 ms to 31 ms. With no
added delay, the combined query cost about 1 ms more locally. It leaves the
second connection available to other requests.

### Connection limit decision

The pool test rotates limits across four rounds, starts a fresh server for each
limit and opens three pairs of pages concurrently within each round. Each limit
serves 24 pages. Connection wait includes setup. A final local run gave these
results.

| Connections per instance | Page median | Page p95 | Connection wait p95 |
| ---: | ---: | ---: | ---: |
| 1 | 64 ms | 163 ms | 45.9 ms |
| 2 | 50 ms | 141 ms | 13.8 ms |
| 3 | 44 ms | 142 ms | 17.4 ms |
| 4 | 44 ms | 142 ms | 17.1 ms |

Keep the existing hosted default of two. More connections did little for the
slowest pages in this test and multiply across server instances. After an
approved release, check the **Server activity** table for repeated waits and
queueing. If execution dominates, inspect the slow read first. If waiting
dominates, compare concurrent requests, cache fills and the database's total
connection capacity before changing the limit. The local test cannot reproduce
hosted network delays, database wake-ups or production concurrency.
