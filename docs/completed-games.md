# Completed-game updates

The website continues to read PostgreSQL only. The new worker checks NHL schedules
for **final** games, including overtime and shootouts. It never polls live game
feeds. A team playing at the same time as another final does not receive a
partial box score. Preseason is excluded.

## Operating modes

| Vancouver time | Job | Work |
| --- | --- | --- |
| 10 am through 12:30 pm on Saturday and Sunday | Every 30 minutes | Check for new finals |
| 1 pm through 3:30 pm every day | Every 30 minutes | Check for new finals |
| 4 pm through 11:45 pm | Every 15 minutes | Check for new finals |
| Midnight through 1:30 am | Every 30 minutes | Check for late finals |
| 2:15 am | Overnight | Full daily recovery, corrections and advanced data |
| 9:15 am | Morning | Same recovery and advanced sources, with a one-day correction lookback |

EventBridge Scheduler uses `America/Vancouver`. Times are local start targets.
The scheduler [skips a nonexistent local time and runs a repeated time once](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html).
The morning job also recovers overnight gaps. There are 42 lightweight checks
on weekdays and 48 on weekends, plus two full coordinator runs each day.
The weekend rule adds six early checks before the daily 1 p.m. start.
An empty schedule still costs a check. There is no always-running service.
The target of 15–20 minutes from
an evening final to visible statistics depends on the NHL publishing its data,
container startup, available database capacity and the number of simultaneous
finals. Daytime and late-night polling intervals are longer.

## Local commands

From the repository root with a migrated PostgreSQL database, preview without writes.

```bash
uv run --project pipeline --frozen sportsball completed-games --preview
```

To import and publish locally, omit `--preview`. Add `--revalidate` only when
the web origin and machine token refer to the website serving that same database.
The hosted worker requires both. Run the [full daily job](daily-ingestion.md)
to initialize a database, recover older gaps and collect corrections.

The new coordinator takes the existing session lock. An overlapping lightweight
check skips. A single schedule page starting two UTC dates back covers the
previous nights across UTC midnight. Only regular-season and playoff games marked
`FINAL` or `OFF` through the run date are candidates. Two existing team rows and
an event snapshot prevent a repeat download. No-change checks record a separate
`completed_games` audit, leaving daily freshness, discovery checkpoints and
website caches alone.

Each new game's schedule row, box score, play-by-play, original source payloads
and a pending `daily_work.completed_publication` marker commit in one transaction.
A disagreement between feeds leaves the prior game intact. A later check retries
the missing game. Each complete season batch refreshes participating profiles,
reconciles game-derived season totals, replaces only those players' official
splits, updates schedule context including next-season fallback, and requests the
latest available official standings. Profiles share one four-request-per-second
limit across four workers. A failed source can defer official statistics until
recovery. MoneyPuck and historical summaries remain independent full-run work.

Readers can see game facts before derived totals. The publication marker stays
pending until the dependent operations and configured cache expiration succeed,
so an interrupted run can resume even outside the lookback. The health endpoint
continues to measure the full daily coordinator. Inspect both job names, the
unfinished work check, and the latest ECS exit codes during rollout.

## AWS release procedure

Production lives in Oregon. Use the existing personal account, private archive,
direct ingestion role, web token and website origin. Keep deployment permissions
temporary and scoped. No migration, new database, permanent access keys, NAT
gateway, load balancer or backup changes are needed.

1. From the repository root, confirm the AWS account with `aws sts get-caller-identity`.
   Use a short-lived provisioning profile and Terraform 1.14.7. Check the selected
   subnets share a VPC with a working Internet Gateway route. The worker gets a
   public address while running, no inbound rules, and only outbound HTTPS and
   PostgreSQL. Check for existing resource names and the dedicated state object.
   Never reuse the hosted storage state key.
2. Initialize `terraform -chdir=infra/ingestion init -backend-config=backend.hcl.example`.
   Keep private operator values in an ignored `production.auto.tfvars.json` or
   use an external `-var-file`. Set `public_subnets` and, after approval,
   `provisioning_approved=true`. Initially omit the image and leave scheduling off.
   Review a saved plan before each apply. The first apply creates the private
   registry, cluster, log group, security group, roles, queue and schedule group.
3. Create the Standard SecureStrings `/sportsball/ingestion/database-url` and
   `/sportsball/ingestion/revalidation-token` in Parameter Store outside Terraform.
   Use the existing direct `sportsball_ingestion` URL for `sportsball`, with
   only `sslmode` and optional `channel_binding` query parameters. The adapter
   enforces certificate verification. Pass values via an SDK or protected input,
   never command arguments, logs, image layers, plan files or Git. Do not
   overwrite existing values on a redeploy.
4. Build the reviewed commit and publish to the private registry with an immutable
   tag. Use an isolated Docker configuration for temporary ECR login.

```bash
repo=$(terraform -chdir=infra/ingestion output -raw repository)
revision=$(git rev-parse HEAD)
aws ecr get-login-password --region us-west-2 | docker login --username AWS --password-stdin "${repo%/*}"
docker buildx build --platform linux/amd64 --provenance=false --push \
  -t "$repo:$revision" -f infra/ingestion/Dockerfile .
aws ecr describe-images --region us-west-2 --repository-name sportsball-ingestion \
  --image-ids imageTag="$revision" --query 'imageDetails[0].imageDigest' --output text
```

5. Set `image_digest` to the returned SHA-256 digest. Review and apply with
   schedules still disabled. Run `scripts/hosted/fargate-run.sh preview` and
   inspect the schema check, eligible IDs and exit code. The preview forces
   read-only transactions. A successful launch alone does not verify the task.
6. With manual publication approval and no active production coordinator, run
   `scripts/hosted/fargate-run.sh completed --publish` or a full rehearsal with
   `ingestion --publish`. Check the exact image, CloudWatch logs under
   `/sportsball/ingestion`, audit, database health, final counts and website
   invalidation when data changed. Distinguish pending advanced coverage from
   ingestion failures. Review elapsed time and cost before enabling.
7. After merge and activation approval, set `rehearsed_digest` to the verified
   release and `schedules_enabled=true`. Review the plan for six schedule
   changes only. Disable GitHub's scheduled writer with
   `gh variable set DAILY_INGESTION_ENABLED --body false`, check for active jobs,
   apply the plan and verify all six schedules. Keep `HOSTED_JOBS_ENABLED` and
   backup settings unchanged. Confirm the next scheduled task's actual exit code,
   data health and logs. Remove temporary provisioning permissions.
8. For rollback, disable all six schedules first, verify there are no running
   tasks, then restore `gh variable set DAILY_INGESTION_ENABLED --body true`.
   If activation fails partway through, reconcile actual schedule states before
   restoring the fallback. Preserve the audit history, ECR image, state and data.

EventBridge retries failed dispatches twice within five minutes for checks or
30 minutes for full jobs. Exhausted dispatches go to the encrypted
`sportsball-scheduler-failures` queue. ECS runtime failures require inspection of
stopped tasks and the 14-day logs. A successful dispatch does not imply successful
publication. GitHub's workflow email alerts do not cover AWS tasks. The worker
has a 12-minute check timeout and a 90-minute full timeout. Future code releases
require a new image digest and rehearsal. Merging a PR alone does not deploy it.

## Cost assumptions

For a 30-day month with 22 weekdays and eight weekend days, 1,308 checks at
one billed minute plus 60 full tasks at 19 minutes come to 21.8 lightweight
task-hours and 19 full task-hours. At Oregon Linux x86
rates, 0.5 vCPU and 2 GiB for checks and 1 vCPU and 6 GiB for full jobs cost
about US$1.91 combined, plus about US$0.20 for public IPv4 at those durations.
At three minutes per check the same estimate including IPv4 is about US$3.60.
The US$3–5 AWS planning allowance includes room for small image and log costs.
It excludes existing storage, unusual transfers, taxes, currency conversion and
Neon activity. Frequent wakeups and write history can increase Neon charges.
Verify billed duration, archive growth and both providers' billing after rollout.
The existing AWS budget alert does not cap spending.

Pricing references include [Fargate](https://aws.amazon.com/fargate/pricing/),
[IPv4](https://aws.amazon.com/vpc/pricing/), [Scheduler](https://aws.amazon.com/eventbridge/pricing/)
and [Neon](https://neon.com/pricing).
