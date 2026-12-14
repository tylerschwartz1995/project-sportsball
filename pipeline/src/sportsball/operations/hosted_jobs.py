"""Portable hosted job adapter: direct Neon TLS, no tunnels or migrations."""

import os
import subprocess
import sys
import time
from pathlib import Path

from sqlalchemy.engine import make_url

from sportsball.operations.database_backup import backup

ROLES = {
    "ingestion": "sportsball_ingestion",
    "corrections": "sportsball_ingestion",
    "completed": "sportsball_ingestion",
    "preview": "sportsball_ingestion",
    "health": "sportsball_web",
    "backup": "sportsball_backup",
}


def database_environment(value: str, mode: str) -> dict[str, str]:
    url = make_url(value)
    if url.drivername not in ("postgresql", "postgresql+psycopg"):
        raise ValueError("expected PostgreSQL credentials")
    if not url.host or not url.host.endswith(".neon.tech") or "-pooler" in url.host:
        raise ValueError("hosted jobs require a direct Neon connection")
    if url.username != ROLES[mode] or not url.password or not url.database:
        raise ValueError("use the dedicated database role for this job")
    if url.port not in (None, 5432) or set(url.query) - {"sslmode", "channel_binding"}:
        raise ValueError("unsupported database connection options")
    # Bundled libpq/OpenSSL may not locate the host trust store with "system".
    roots = next(
        (
            str(path)
            for path in (Path("/etc/ssl/certs/ca-certificates.crt"), Path("/etc/ssl/cert.pem"))
            if path.is_file()
        ),
        None,
    )
    if roots is None:
        raise RuntimeError("operating system CA certificate bundle is unavailable")
    # Never accept a URL option that disables certificate verification.
    url = url.set(
        drivername="postgresql+psycopg", query={"sslmode": "verify-full", "sslrootcert": roots}
    )
    return {
        **os.environ,
        "SPORTSBALL_DATABASE_URL": url.render_as_string(hide_password=False),
        "PGHOST": url.host or "",
        "PGPORT": "5432",
        "PGDATABASE": url.database or "",
        "PGUSER": url.username or "",
        "PGPASSWORD": url.password or "",
        "PGSSLMODE": "verify-full",
        "PGSSLROOTCERT": roots,
        "PGCONNECT_TIMEOUT": "15",
    }


def pipeline(arguments: list[str], env: dict[str, str]) -> int:
    # Keep potentially sensitive exception details out of CloudWatch.
    hosted_task = bool(env.get("ECS_CONTAINER_METADATA_URI_V4"))
    start = time.monotonic()
    result = subprocess.run(
        [sys.executable, "-m", "sportsball.cli", *arguments],
        env=env,
        check=False,
        stderr=subprocess.DEVNULL if hosted_task else None,
    ).returncode
    print(f"command={arguments[0]} elapsed={time.monotonic() - start:.2f}s exit={result}")
    return result


def run_job() -> int:
    if os.environ.get("HOSTED_JOBS_ENABLED") != "true":
        raise RuntimeError("hosted jobs remain disabled")
    mode = os.environ["JOB_MODE"]
    if mode not in ROLES:
        raise ValueError("unsupported hosted job")
    env = database_environment(os.environ["SPORTSBALL_DATABASE_URL"], mode)
    if mode in ("ingestion", "corrections", "backup") and not os.environ.get("AWS_ROLE_CONFIGURED"):
        raise ValueError("S3 access must be configured")
    if mode == "backup" and not env.get("BACKUP_BUCKET"):
        raise ValueError("backup bucket is required")
    if mode in ("ingestion", "corrections"):
        if not env.get("SPORTSBALL_ARTIFACT_S3_BUCKET"):
            raise ValueError("archive bucket is required")
        env["SPORTSBALL_ARTIFACT_BACKEND"] = "s3"
    if mode == "preview":
        env["PGOPTIONS"] = "-c default_transaction_read_only=on"
    if pipeline(["verify-database-schema"], env):
        return 1
    if mode == "preview":
        return pipeline(["completed-games", "--preview"], env)
    if mode == "completed":
        if not env.get("SPORTSBALL_WEB_URL") or not env.get("SPORTSBALL_REVALIDATION_TOKEN"):
            raise ValueError("website configuration is required for hosted game publication")
        return pipeline(["completed-games", "--revalidate"], env)
    if mode == "backup":
        backup(env)
        return 0
    if mode == "health":
        return pipeline(["check-data-health"], env)
    arguments = ["daily-update"]
    if mode == "corrections":
        arguments.extend(["--correction-days", "1"])
    for key, option in (("INPUT_RUN_DATE", "--run-date"), ("INPUT_SEASON_ID", "--season-id")):
        if env.get(key):
            arguments.extend([option, env[key]])
    if env.get("INPUT_SKIP_MONEYPUCK") == "true":
        arguments.append("--skip-moneypuck")
    result = pipeline(arguments, env)
    health = pipeline(["check-data-health"], env)
    website = 0
    if env.get("SPORTSBALL_WEB_URL"):
        website = pipeline(["revalidate-website"], env)
    return 1 if result or health or website else 0
