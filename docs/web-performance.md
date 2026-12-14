# Web performance

## Open the private dashboard

On this Mac, double-click **Sportsball Performance** on the Desktop. If prompted,
choose **Sign In** and complete the Vercel CLI login in your browser. Future
launches use that login while it remains valid. Each launch checks the team
and project, requests up to 500 log entries from the last 55 minutes for the
current production deployment and opens **Production logs → Latest refresh**.
The report shows the check time and the last measurement. Overlapping imports
are deduplicated. If the check fails or has no measurements, choose **Open
Saved Report** to keep working from the last successful snapshot.

For offline use, open `~/.sportsball/performance/index.html` in a browser. On
macOS use `open ~/.sportsball/performance/index.html`. The report contains its
data. Reloading the browser reads the saved file. Launch the Mac app again to
fetch a new window. There is no background polling, schedule, website route,
public asset, read API or separate hosting service.

Select a source, run or UTC day, comparison and device. For Teams and Search
choose **Tab ready** in a local benchmark, then check **Page navigation** for
the full response and render. For table responsiveness, choose **Column sorting**
in the local archive or signed-in fixture. Opening the report with `#sorting`
selects the archive and the previous run with sorting data when available.
For app launch and game navigation, select **Games interactions**. Opening
the report with `#games` selects this comparison in the local archive. The
first scoreboard shows when the matchup is visible. First game details
measures the actual scoring panel. Return rows measure content available
from this visit. Check **Page navigation** for the full server response.
Change **Measurement** to inspect search, page loads, background requests,
HTML size, connection waits, session checks or other recorded timings. Sort
the tables by a column heading.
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
- **Release comparison** shows separately timed visits to the live site.
  Compare the full visit and the individual steps. Interrupted attempts are
  counted separately and excluded from timing. The launcher preserves these
  results. It does not drive a signed-in browser.

The reporting command saves a normalized `history.jsonl` next to the report.
Only known routes, labels, dates and numeric measurements are retained. The
report omits SQL text, search terms, entity IDs, request IDs, cookies and
account details. Raw hosting exports may contain sensitive information. Keep
them out of Git and the public directory.

### Install or update the Mac app

Use the web dependencies, Apple's command line tools including Swift, and
Node and npm available from Finder's launcher path (`/opt/homebrew/bin` or
`/usr/local/bin`). Run this from the repository root.

```bash
npm run performance:install-mac --prefix apps/web -- --scope tylerschwartz1995s-projects
```

The installer caches the pinned Vercel CLI through npm and builds a local
app containing the report tools and icon. The app works across Git branch
changes. It uses the CLI's own sign-in and stores no credentials in the app
bundle. For an update, move the old app out of the Desktop directory and run
the installer again. Saved reports remain in the home directory.

## Check a new feature

1. Pick a user action, the first useful content the user should see, and
   nearby pages that share queries or components. Check saved timings for
   context. Use a fresh baseline when the data, device or test changed.
2. Run the same steps on production builds before and after the change.
   Match the dataset and cache conditions, and compare desktop and mobile
   separately. Import each run before another test overwrites the output.
   For a new screen, measure its first version and recheck existing pages.
3. Investigate changes in the median, slowest samples and failures. Compare
   browser timing to page data, session checks, cache hits, query time and
   connection waits. Check page size and background requests if those times
   stayed flat. Include the observed effect and any limits in the PR.
4. Cover important new paths in the signed-in benchmark or browser suite.
   Add the corresponding route template to the app's
   [route mapper](../apps/web/src/lib/performance-route-context.ts) and
   [report labels](../apps/web/performance/records.mjs) where needed.
   Keep identifiers and raw URLs out of the report.
5. After an approved release, verify the deployment, repeat a comparable
   signed-in visit and refresh the report. Compare like sources. Check the
   sample count, time range and any import limit before drawing conclusions.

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

The fixture benchmark also signs into a separate local server using the real
Better Auth session store and the test email provider. It requires one live
checkout on each Games request and connection reuse on the second request.
This control runs separately from the browser timing samples. Run the
following from the repository root to include a 35-second reading pause.

```bash
(
  cd apps/web &&
  SPORTSBALL_RUN_WEB_FIXTURE_TESTS=1 \
  SPORTSBALL_WEB_DATABASE_URL=postgresql://sportsball:sportsball@localhost:5432/sportsball_web_test \
    node performance/sessions.mjs
)
```

This writes test sessions only to the disposable fixture. Run it separately
from the passkey browser tests, which revoke and expire fixture sessions.
It prints actual local timings. It does not simulate a Neon wake-up.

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

For an existing export, run the following and select **Production logs** in
the saved report. These manual imports are grouped by UTC day.

```bash
npm run performance:report --prefix apps/web -- --production /absolute/path/to/export.jsonl
```

When the Vercel CLI is already authenticated for the project, pipe a bounded
window directly to the importer to avoid keeping raw logs on disk.

```bash
vercel logs --deployment sportsball-iota.vercel.app --project sportsball \
  --scope tylerschwartz1995s-projects \
  --environment production --since 55m --limit 500 --json --non-interactive |
  npm run performance:report --prefix apps/web -- --production -
```

Check the count and date after importing. Log availability, sampling and
truncation affect the result. Compare windows with similar traffic and release
versions. The dashboard groups production events by UTC date, so a release day
can contain both versions. Production performance changes require measurements
from the deployed version.

### Record a signed-in release comparison

Use the same steps, browser and completion criteria on both releases. Save
one JSON object per completed step in a private JSONL file. Use the same ISO
timestamp for `run` across all trials on one build and a new one for the next.
Number trials from 1 to 1,000 within a run. Set `value` to elapsed milliseconds.
For an interrupted trial, record just one `incomplete-check` at the failed step
and omit the timing. Example records follow.

```jsonl
{"source":"check","event":"browser-check","run":"2026-11-01T02:00:00Z","recordedAt":"2026-11-01T02:00:01Z","device":"desktop","route":"games/detail","trial":1,"value":400}
{"source":"check","event":"incomplete-check","run":"2026-11-01T02:00:00Z","recordedAt":"2026-11-01T02:00:02Z","device":"desktop","route":"games/detail","trial":2}
```

Pass that file as an absolute path to `performance:report` without the
`--production` flag. The full-visit median uses the sum of step timings for
each completed trial. Individual step medians generally do not sum to it.

## What the checks measure

`PAGE_CONTENT` starts at document navigation. `NAV_CONTENT` starts at a link,
filter or history action. `SEARCH_CONTENT` starts with the last input and
includes the typing delay. Each ends after the resolved primary content mounts
and two animation frames run. The game measurement waits for the selected
panel, even when the score or matchup appears first. Game Flow renders its
SVG with the panel. Images can finish later. The browser also exposes `sportsball-document-content` and
`sportsball-navigation-content` in its Performance timeline.

The [Games browser check](../apps/web/performance/games.mjs) records
`GAME_CONTENT` independently. It waits for the selected date, table, shot
map, both Game Flow series or other target to render in the viewport.
It covers app launch, adjacent days in both directions, another week,
opening a completed game, all six views, returning to the schedule and
reopening the game. The initial scoring panel is part of opening the game.
The fixture uses an overtime playoff game. The archive uses a full NHL game.

Production includes a finite `gameStep` on sampled page and navigation
timings, with an optional `previewMs` when a scoreboard or recent page
painted early. The dashboard derives its Games view from those same events.
Changing a date in production includes calendar jumps. Controlled runs
also time a week change and a return to the previous day separately.
Rapid clicks supersede earlier measurements. A cancelled destination cannot
complete the timer for a newer click.

**Session checks after inactivity** groups authorized checks by the gap
since any preceding check on that server instance. The first check, gaps
under 10 seconds, gaps under five minutes and longer pauses are separate.
These groups have no user identifiers and make no extra requests. They
can flag slower starts. They cannot distinguish a new process, a database
wake-up and connection setup by themselves. Select **All devices** to see
server observations without a browser label.

**Session database connections** uses the same groups. **Reused** is the
share of checkouts that used an existing connection. **Wait** includes
opening a new connection or queuing for the pool. **Held** measures the time
from checkout to release, including driver work and any renewal. A check
can have multiple checkouts. The table uses per-check totals and leaves
older checks without this breakdown out. The placement count uses only
checks with a reported runtime region. A long wait on a new connection can
include database startup. Compare with the provider's compute history
before attributing the full wait to a wake-up.

The local benchmark also records `TAB_CONTENT` for Teams from Standings and
Search from a player profile. It starts at the click and checks for an enabled
team link or search field in the viewport, allowing a frame for paint. Compare
that timing with `NAV_CONTENT`, which still waits for the resolved route.
This extra browser check runs only in the benchmark.

`SORT_CONTENT` times a column click or tap through the same two-frame
completion marker as navigation. The benchmark reports this action separately
so faster local sorts cannot lower the apparent time to navigate to a new page.
This measurement stays in the private report. The normal production telemetry
and its sampling policy are unchanged.

The primary Search link can show the working form immediately. Early typing
stays in the same field while the route loads. Teams can show the most recent
matching directory for up to 30 seconds after viewing it in the same tab.
Standings can supply the regular-season list only after the server confirms
the membership and every record against the game results. Changes in season
or phase, incomplete coverage, a hidden tab or signing out prevent reuse.
The first visit without matching data waits for the server. If fresh data
arrives while someone is pressing a link, Teams keeps the original link in
place through the click or tap. Cancelling the gesture shows the refreshed
directory. A tab that opens immediately scrolls to the top once. The fresh
response preserves any scrolling since then. Every tab still uses normal
route navigation and access checks.
No list is saved to disk.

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
| Tab ready on the matching fixture | 150 ms | 150 ms |
| Sort a column | 150 ms | 250 ms |
| Search including typing delay | 450 ms | 750 ms |
| Initial document or app launch | 1,000 ms | 3,000 ms |
| Local day, scoreboard, repeat panel or recent page | 125 ms | 200 ms |
| Different week, opening details or first game tab | 300 ms | 550 ms |

The suite also checks the following.

- Each measured document opens with zero automatic route requests, at most
  2,300 elements and at most 85,000 compressed HTML bytes.
- App launch must avoid a redirect. A cold schedule uses at most one SQL
  statement. Local dates and repeat tabs must perform zero navigations,
  session checks or SQL calls. A new week, new view or recent page can
  request at most one route. Returning to a recent page still revalidates.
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
- Browser tests release a delayed Teams response between press and release.
  They check that choosing a team stays in the app, cancelling stays on Teams
  and both paths record the completed navigation.
- The fixture checks skater stats, a player game log and a team game log.
  The populated archive adds goalie stats and a goalie game log. A column
  change must update the URL and active heading without a route request or
  SQL read. The archive also checks order across the first two pages and
  verifies that paging reuses the same data.
- A populated archive also verifies that the second page of 50 team lines
  needs no route or SQL request. Smoke tests cover local standings changes,
  history navigation, private access and the dashboard's offline behavior.
- Production builds must include the selected route's static asset map and
  trace it into the server package. Recheck the manifest parser when upgrading
  Next.js. The app can still navigate without those optional hints.

## December 2026 returns to Games

These are median times to usable content in local production builds against
the same fixtures as #211. A loopback relay delayed each PostgreSQL reply to
the session store by 60 ms on both builds. Browser measurements used
Chromium on desktop and the throttled mobile profile. The test used the
real Better Auth session lookup, with email verification supplied locally.

| Action | Trials per device and build | Desktop before → after | Mobile before → after |
| --- | ---: | ---: | ---: |
| Launch on a fresh process | 8 | 507 → 505 ms | 1,156 → 1,144 ms |
| Reopen Games after 35 seconds | 4 | 320 → 128 ms | 939 → 800 ms |
| Change day after 35 seconds | 3 | 287 → 101 ms | 308 → 168 ms |

All 14 short returns reused the session connection and still performed a
database read. The previous build reconnected each time. Both clients had
released their idle connections at 65 seconds in a separate check, and
each opened a fresh one after five minutes. No session traffic occurred
during the wait. This test exercises connection setup and reuse. It cannot
measure a hosted compute wake-up.

Separately, both database roles use the same Neon pooler. On that endpoint,
the read-only website role made eight fresh connections per mode from the
development machine. Alternating the modes with the database already awake,
median connection setup fell from 624 to 524 ms using direct TLS. Median
time through `SELECT 1` fell from 743 to 615 ms. Both modes verified the
certificate and hostname. This measures one network path to the database.
The saving on a hosted request depends on the distance to the pooler.

The local archive and signed-in fixture benchmarks kept the same query
counts and zero automatic route requests. Recheck production after release,
especially the first visit after five minutes and normal active navigation.

## December 2026 Games comparison

These are median milliseconds to visible content on the local archive, over
three visits per device. The same journey ran against `832af4c` and the
optimized build. Mobile uses the network and CPU limits above. The Open app
row starts at `/` with a populated week already in the server cache.

| Action | Desktop before | Desktop after | Mobile before | Mobile after |
| --- | ---: | ---: | ---: | ---: |
| Open app from the root link | 42 | 38 | 683 | 550 |
| Change day in the displayed week | 22 | 12 | 181 | 22 |
| Change week | 24 | 24 | 182 | 189 |
| See the selected game's scoreboard | 29 | 11 | 219 | 21 |
| See the first scoring panel | 29 | 29 | 219 | 220 |
| Open Game Flow | 373 | 23 | 707 | 183 |
| Return to Box Score | 23 | 15 | 179 | 25 |
| Return to the schedule | 23 | 16 | 171 | 19 |
| Reopen the game | 24 | 15 | 161 | 16 |

The installed Home Screen app starts at `/games`. It already skipped the
root redirect. With cached server data its full mobile page timing was
841 ms on both builds. A cold schedule now requires one
database statement. Production session checks and database wake-up time
can still dominate a launch after inactivity.

The first scoring panel, other first tab visits and a week change still
need a server response. Hovering a game now prepares static files only.
After a long desktop hover this can mean waiting longer for details after
the click. It avoids duplicate protected reads while moving over a schedule.
Recent returns can display existing content during the server check. Use
the navigation measurement to see when that check and rendering finish.

## December 2026 initial local comparison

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

## December 2026 signed-in production check

Five completed desktop visits on `99cf12e` and five on `7dd847d` used the
same browser and account. Each started on the October 7, 2025 Games slate,
opened a finished game, visited Standings, checked Toronto's lines and
searched for a player. These are median milliseconds from a browser action to
visible content, including automation overhead. Repeated visits can benefit
from warm caches. This small sample cannot predict the experience of all
visitors or mobile devices.

| Action | Before | After |
| --- | ---: | ---: |
| Open Games | 747 | 426 |
| Open a finished game | 708 | 389 |
| Open Standings | 493 | 416 |
| Open Teams | 61 | 286 |
| Open a team profile | 703 | 393 |
| Open team lines | 628 | 492 |
| Open Search | 59 | 396 |
| Type a search and see results | 690 | 568 |
| Open a player profile | 703 | 388 |
| **Full visit** | **4,756** | **4,205** |

The completed visits were 11.6% faster overall. Teams and Search took longer
to open after reducing automatic background requests. Three additional
attempts on the new release were interrupted and excluded from timings. Two
very early team selections failed to reach the expected profile. This did
not repeat in 20 simulated runs or three deliberate live checks. One search
typed immediately failed to run automatically. Delaying page scripts
reproduced that failure locally on desktop and mobile.

In the initial post-release log window, the 76 measured page reads waited at
most 41 ms for a connection. The median of 73 session checks was 129 ms, with
a peak of 988 ms. In a later window, 12 slow queries included connection
waits up to 1,063 ms even though the 16 page reads finished within 32 ms.
Check background refreshes separately before attributing those waits to a
page interaction.
