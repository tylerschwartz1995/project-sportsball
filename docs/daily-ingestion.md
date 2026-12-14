# Daily ingestion

## Operating contract

Neon/Vercel/GitHub Actions is the selected deployment. See
[hosted preparation](hosted-preparation.md). **Daily production ingestion was activated
on September 30, 2026, with Tyler’s explicit approval.**
All Actions jobs require `HOSTED_JOBS_ENABLED=true`, including manual dispatch.
Scheduled ingestion also requires `DAILY_INGESTION_ENABLED=true`; daily backup
uses `DATABASE_BACKUP_ENABLED=true`. The hosted job and daily ingestion flags are
true; the backup schedule flag remains false. See the
[activation record](hosted-readiness.md#daily-ingestion-activation--september-30-2026).

The site publishes completed-game statistics. The separate
[completed-game worker and Fargate release procedure](completed-games.md) cover
incremental checks, rollout and rollback. Live scores remain out of scope.
Until the AWS cutover, GitHub's overnight run targets
1 a.m. Vancouver time once daily using the `America/Vancouver` timezone.
Delayed source updates are picked up on the next daily run, or through a manual rerun when needed. This is an intended start time, not
a publication guarantee. GitHub schedules
can be delayed or dropped. See [GitHub scheduling documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

The coordinator owns data policy; Actions only invokes it. The same command
runs locally against PostgreSQL using Python and Polars. The website reads
stored data only and never fetches NHL or MoneyPuck while rendering.

## Refresh and publication order

`sportsball daily-update` performs the following work:

1. Acquire a PostgreSQL session advisory lock shared by scheduled and manual
   daily coordinators. An overlapping invocation exits without starting a run.
   The lock also proves an interrupted earlier daily coordinator is gone; its
   still-running parent and children are marked failed, retaining their audit IDs.
2. Refresh schedules from three days before through seven days after the UTC
   run date. Resolve the active season from an override or the latest stored
   regular-season/playoff game within that lookahead.
3. Enroll the active season and resume previously enrolled unfinished seasons.
   Reconcile weekly schedule pages from September through August, including
   future games. A separate `covered_through` cursor revisits the entire gap
   since the previous discovery, even if the future schedule was already loaded.
   Each page commits before advancing its cursor. Completed active-season
   sweeps restart after seven days to pick up distant schedule changes.
4. Queue recent final games for corrections, plus every missing final game
   anywhere in the enrolled season and all unfinished game tasks. Missing and
   failed games get priority. Process up to 100 games per season per invocation.
   Games omitted by the bound remain queued after the correction window passes.
5. Refresh box scores, play-by-play, and participating player profiles.
   Four profile workers share one NHL request throttle and parent audit. Failed
   profile refreshes also remain retryable after their original game date.
   Postponed/non-final queued games wait for play without becoming health errors.
6. Refresh the current/enrolled season's NHL Stats summaries used by career,
   historical, and draft-outcome pages. This existing transactional import also
   rebuilds historical peaks and era baselines. It does not reload the entire
   all-time archive.
7. Rebuild game-derived and NHL profile-derived season totals only if the
   season's prerequisite work is complete. Previous aggregates remain when
   discovery, profiles, or game imports are incomplete.
8. Independently attempt MoneyPuck season, team-game, player-game, shot, line,
   pairing, and derived unit imports after the season has a final game. Record
   supported game coverage by regular season/playoffs separately from successful
   download timestamps.
9. Refresh official standings, attempt up to 100 missing player profiles, and
   rebuild descriptive schedule context if core ingestion has no failures.
10. Finish the parent audit. Actions runs health diagnostics even after an
    ingestion failure and optionally expires configured website caches after
    successful core publication.

The schedule discovery page bound defaults to 64 for each of the gap and
season-sweep passes (`--max-schedule-pages`). The game bound is `--max-games`.
These bounds apply per enrolled season. Historical repair dates use source
snapshots available **now**, not point-in-time historical revisions. Game
selection uses the NHL game date; audit clocks use UTC. Regular season and
playoffs retain their existing separate data contracts. Preseason games do not
enter completed-game statistical ingestion.

## Persistent state and failure behavior

- `daily_schedule_checkpoints`: next weekly page, results discovery coverage,
  and last sweep activity per season. This is separate from historical backfill
  checkpoints and does not imply historical backfill certification.
- `daily_work`: dataset/source key, season, status, attempt count, latest parent
  run, check/publication timestamps, retry time, error, and coverage counts.
- `completed_publication` rows in `daily_work` track committed game snapshots
  awaiting derived data or cache refresh. A lightweight run has its own
  `completed_games` parent and never resets full-run freshness.
- `ingestion_runs.parent_run_id`: explicit parent/child provenance. Existing
  standalone imports retain a null parent.

Short transient retries stay in the existing throttled clients. Failed daily
work receives a persisted two-hour cooldown. Interrupted work is retried after
another coordinator obtains the lock. Failed work never expires merely because
it is old. Cooling-down failures do not crowd out other eligible games.

The parent is `succeeded` when all requested work is complete, `degraded` when
core NHL publication succeeds but advanced data is pending/failed, or `failed`
when core work is incomplete. Actual import failures still exit unsuccessfully,
including advanced-only failures. Expected missing advanced game coverage is
reported as a warning, with an error after its documented grace period.

Transactions remain scoped to a game or source dataset. This is not a global
atomic snapshot: readers can see new game facts before rebuilt season totals.
Incomplete derived totals are not deliberately published; the previous complete
aggregate remains while prerequisite work retries. `published_at` on a season
job describes that dataset, not a guarantee that all providers agree.

MoneyPuck coverage checks count game/dataset presence, not every individual
player or shot. They exclude unsupported playoff player/line datasets. Exact
row-level validation remains in the source importers and historical audit.
MoneyPuck's files can lag NHL results; a successful unchanged download cannot
clear a missing-game coverage warning.

## Local operation and recovery

Apply the release's migrations separately, then run:

```bash
uv run --project pipeline --frozen sportsball verify-database-schema
uv run --project pipeline --frozen sportsball daily-update
uv run --project pipeline --frozen sportsball check-data-health
```

A bounded NHL-only recovery:

```bash
uv run --project pipeline --frozen sportsball daily-update \
  --run-date 2026-01-15 --season-id 20252026 \
  --correction-days 5 --max-games 100 --skip-moneypuck
```

An unsuccessful bounded invocation can mean unfinished work remains, rather
than lost progress. Run again after the retry time. After fixing malformed
source/schema data, wait for the cooldown or the next scheduled invocation.
Never reset checkpoints or delete facts to make health green. Older completed
game corrections outside the normal window remain explicit repair operations.
Draft selections remain a separate seasonal import (`ingest-draft-history`).

The first run after migration enrolls the resolved season. This is not a full
archive bootstrap. Existing historical backfill commands still prepare earlier
seasons; explicitly select a missed older season if it was never enrolled.

## GitHub Actions operation

- `.github/workflows/daily-ingestion.yml`: 1 a.m. Vancouver time once daily, manual overrides,
  schema verification, coordinator, health checks and optional cache invalidation.
- `.github/workflows/ingestion-health.yml`: manual-only, dedicated read credentials.
- `.github/workflows/database-backup.yml`: 07:17 UTC, direct PG18 dump to private S3.
- Jobs run only on main and require explicit hosted/schedule enable flags.
- Daily jobs never apply migrations; release migrations run separately as owner.
- Health still runs after a normal unsuccessful ingestion exit. Hard termination
  or runner loss can prevent it; failure notifications cannot detect dropped schedules.
- GitHub OIDC supplies temporary, prefix-scoped S3 credentials. Ingestion and
  backups use different roles and direct Neon URLs; the website uses pooling.

Follow [the hosted rollout gates](hosted-preparation.md) for restore testing,
secrets, private access, notifications, cost measurements and final activation.

## Capacity and retained data

NHL requests remain incremental; MoneyPuck still downloads source archives and
replaces changed/current season tables using the existing importers. Identical
raw artifacts are deduplicated by checksum; each genuinely revised archive is
retained. There is no automatic source-archive deletion policy. Migration 0028 adds an
opt-in version-pinned S3 backend for new file artifacts; PostgreSQL remains the
local default and existing bytes are not moved. See [hosted preparation](hosted-preparation.md).
There is also no new unchanged-normalization shortcut: preserving correction
and repair behavior takes priority until measurements justify that optimization.

Before hosting selection, measure database/artifact growth, download bytes,
peak memory, per-source duration, and complete-run time against the 90-minute
workflow limit. Synthetic recovery tests do not establish real-season capacity
or upstream publication deadlines. Storage sizing and live load measurements
remain deployment prerequisites, not evidence supplied by unit tests.

## Source-change runbook

1. Inspect the Actions summary and the parent/child audited failure.
2. Identify source unavailability, schema change, missing identity, or DB error.
3. Preserve existing facts and retained source artifacts; repair the adapter
   with a small recorded fixture and run the relevant isolated database tests.
4. Release the fix, apply any required migrations outside daily automation,
   then rerun the bounded command after its cooldown.
5. Check game coverage, season totals, website caches, and operational health.

The ingestion connection must be direct PostgreSQL or use session pooling;
transaction pooling cannot provide the coordinator's session lock. Do not run
standalone mutating backfills concurrently with the daily coordinator: those
commands retain their separate historical workflows. Automatic interrupted-run
recovery only reconciles parents marked with this coordination version; legacy
running audits still use the existing conservative reconciliation command.
