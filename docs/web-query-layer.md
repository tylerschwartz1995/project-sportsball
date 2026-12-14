# Web query layer

Server Components call parameterized, server-only PostgreSQL queries directly.
No page render calls NHL/MoneyPuck or loops through its own HTTP API. Credentials
use `SPORTSBALL_WEB_DATABASE_URL`, never a `NEXT_PUBLIC_` variable. Hosted web
access uses a restricted read role; ingestion has a separate write role.

`database.ts` maintains a bounded pool across development reloads. Queries map
rows to serializable contracts, preserve nullable observations, and use historical
team identities from `team_seasons`. Career records combine all-time summaries
with detailed fallback rows only where a season/phase/kind is missing.

Active modules cover seasons, standings, teams, players, career/search, game
logs, schedules, box scores, play-by-play, advanced leaderboards/game packages,
and team season units. Retired draft, historical-research, playoff-series, and
schedule-strength query modules and APIs have been removed.

## Read endpoints

- `/api/seasons`: detailed-stat season index.
- `/api/standings?season=...`: official regular-season snapshot.
- `/api/games?season=...&date=...`: games on a real ISO date.
- `/api/games/{id}`: traditional box score.
- `/api/teams?season=...` and `/api/teams/{id}?season=...`: totals and roster splits.
- `/api/players?season=...` and `/api/players/{id}`: complete season totals/profile.
- `/api/health`: uncached database and daily-run readiness.

Identifiers and filter values are validated; failures return generic errors
without connection details. Directories may use bounded/paginated reads while
the corresponding JSON contract returns the complete season. Auth, cache
revalidation, and web-vitals handlers have separate access/validation rules.

## Caching and navigation

The statistical season index refreshes hourly. Active statistics, careers,
team season choices and the default Games calendar refresh every five minutes.
An explicitly selected season moves to 24-hour entries on October 1 UTC of its end
year, after the playoffs and summer. Game IDs resolve to the same season
boundary. Reads spanning multiple seasons keep the shorter interval. Production
and fixture data use separate keys. All shared entries retain the `ingestion`
tag, so the authenticated refresh expires both active and historical reads.
Concurrent requests with identical arguments share work until completion or
failure. A cache hit may include a stale value while Next refreshes it.

These are server data-cache lifetimes. Every private request still follows the
same session checks and private, no-store response policy. The JSON endpoints
retain independent response contracts. Free-text searches bypass shared caches.
The public-facing UI has no performance report or log reader.

Games reads season choices, the calendar and one Monday–Sunday week in one
database snapshot. Team records use the schedule calculation partitioned
by team and phase. For 30 seconds, the open page can switch days within
that week without a request. Leaving the app invalidates this shortcut.
The home address serves the same protected page and
normalizes the URL to `/games` in the browser without a second session check.
An unavailable season falls back to the current season's cache key.

A resolved game panel can be reused for 30 seconds within the same game.
The game ID, score, state, period type and available tabs must still agree.
View links keep the browser's Back and Forward history and preserve controls
in the URL. Opening a recently visited schedule or game can show its last
resolved page while the normal authenticated navigation gets fresh data.
These previews are limited to four exact return addresses in this tab.
Hiding the app expires both shortcuts. If a subsequent click returns to
the original day or game view and the router reuses an expired response,
the page requests a fresh copy before marking that selection ready.
No game data goes into persistent browser storage.

The Teams directory joins season records to the latest official division and conference
in one query. Playoff teams keep their regular-season groupings. Opening Teams
alone skips the form, streak and split calculations. The separate Standings
query reads the season's completed results once up to the official snapshot
date. It also checks that every regular-season team and W-L-OTL record matches
the game-derived directory before the browser can reuse it. The standings API
still returns only the official standings and verified splits. The detailed
table counts eligible faceoffs once per game for both teams. Profiles and game
logs share one query for scheduled and statistical seasons. The roster query
loads only the selected tab. Player profiles combine
identity, basic seasons and career history in a single read plus a separate
cached regular-season advanced read. Search resolves both kinds of matches in
one parameterized statement, keeping Unicode folding and the player result cap.
For detail behavior see [games](game-box-scores.md), [teams and players](team-player-pages.md)
and [advanced analytics](advanced-analytics.md).

Basic player stats use a single query for the selected season, phase, player
type, position and name. The query returns the fields needed to display or rank
the rows in database name order. The server groups team splits once and keeps
incomplete totals unknown. Multi-page skater results send one list per field
and one copy of each team. The browser sorts this data before paging, using
the database name order for ties. The shared cache omits sort and page
parameters. Name searches bypass it. Leaders still use their own small read.

Game logs pass only the selected phase of the season to the browser. The same
URL drives the initial order and later changes to columns, page and page size.
Opening a link directly, switching phase or requesting another season still
goes through the normal server checks.

A visible link alone does not load its destination. Deliberate hover and
keyboard focus can warm a link after 100 ms. Games links warm only shared
static assets so a click cannot race a second private page read. A press on a
schedule matchup starts the same static download. Cancelling a touch does
not request private game data. Selecting
a game on the schedule immediately shows the same teams, date and result
while the server loads the game. On a game tab change, the scoreboard
stays in place until the selected details are ready. On initial entry,
a read that runs longer than 150 ms after the scoreboard arrives can
still stream the two separately.
A click requests the destination's
static chunks alongside its route response. The production build generates an
optional local chunk map from Next's client reference manifests. Missing hints
leave normal navigation intact. CI checks the generated map and server tracing
so framework changes to that internal format become visible.

## Performance telemetry

The browser samples 10% of document loads by default. Set
`NEXT_PUBLIC_WEB_VITALS_SAMPLE_RATE` between 0 and 1 at build time to adjust it.
Document Web Vitals, initial content, client transitions and search timings use
the existing `POST /api/web-vitals` endpoint. It accepts one measurement or a
batch of up to four, validates every item before logging and returns an empty
204 response. The browser queues a burst for at most two seconds and flushes
on page exit. A refused beacon falls back to a keepalive fetch.

The endpoint limits the actual stream to 2 KiB even without trustworthy length
headers. Paths are reduced to route templates. Only fixed view, subview, phase,
game action, device and timing labels are accepted. Searches, entity IDs and session data
are excluded from these events. Browser timings are also readable locally in
the Performance timeline independent of sampling.

The server emits `page-read` for successful production loaders and
`session-check` for authorized page checks. A coarse activity label groups
the interval since the previous check on this instance, across all users.
Session duration is also available
in the response's `Server-Timing` header. Loader timings include counts of SQL
calls, hits, fills, shared in-flight reads and peak wait, execution and queue
depth. Parallel work overlaps. Game panels can finish separately.

Queries taking at least 250 ms emit `slow-database-query`. Set
`SPORTSBALL_SLOW_QUERY_MS` to tune this threshold. Failed calls emit
`database-query-error`, and idle pool failures emit `database-pool-error`.
Query logs include a stable SQL fingerprint and timing fields without parameter
values or connection details. For short investigations,
`SPORTSBALL_READ_TELEMETRY=1` also logs fast queries and individual cache reads.
Leave verbose logging off for normal operation.

Local pools default to 10 connections and a five-second connection timeout.
The local statement timeout defaults to 10 seconds and accepts
`SPORTSBALL_QUERY_TIMEOUT_MS` values from 100 to 60,000 ms. Neon uses two
connections per web instance, a 15-second connection timeout and its existing
provider statement settings. The optional `SPORTSBALL_WEB_POOL_MAX` experiment
accepts 1–4 per web instance. The authentication pool stays separate. See
[benchmarks and private reporting](web-performance.md) before changing limits.

Both hosted pools use [direct TLS negotiation](https://node-postgres.com/features/ssl)
on Neon `-pooler` hosts. The driver starts the encrypted handshake immediately
with PostgreSQL ALPN and still verifies the server certificate and hostname.
This saves one round trip on a new connection. Local and non-pooled URLs
retain their previous behavior. When changing providers or endpoints,
confirm direct TLS support before rollout. Removing `sslnegotiation` restores
the standard PostgreSQL handshake with the same TLS verification.

## Validation

`make web-check` runs lint, types, unit tests, and a production build. The fixture
query and browser suites use a fresh migrated synthetic database; the optional
full-archive integration suite exercises known historical records read-only.
Setup is in [Web development](../apps/web/README.md). Historical performance
audit measurements remain in [the dated report](app-performance-improvements.md);
removed test commands in that report are not current validation instructions.
