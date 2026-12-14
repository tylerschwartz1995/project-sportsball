FROM ghcr.io/astral-sh/uv:0.12.0@sha256:606e70c71c852d03f611b1e56a195d08648507018a7057fab82c4974c4eae105 AS uv
FROM python:3.13-slim-bookworm@sha256:f0fa218d5b06f9b9235024fa061cde2cb141f726de52134471053d2d9b5324a3 AS base
WORKDIR /app

FROM base AS build
COPY --from=uv /uv /usr/local/bin/
ENV UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy
COPY pipeline/pyproject.toml pipeline/uv.lock pipeline/
RUN --mount=type=cache,target=/root/.cache/uv uv sync --project pipeline --locked --no-dev --no-install-project
COPY pipeline/src/ pipeline/src/
RUN --mount=type=cache,target=/root/.cache/uv uv sync --project pipeline --locked --no-dev --no-editable

FROM base
COPY --from=build /app/pipeline/.venv /app/pipeline/.venv
COPY database/alembic.ini database/
COPY database/migrations/ database/migrations/
COPY scripts/hosted/run-job.py scripts/hosted/
ENV PATH="/app/pipeline/.venv/bin:${PATH}" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 POLARS_MAX_THREADS=2
USER 10001:10001
ENTRYPOINT ["/usr/bin/timeout", "--kill-after=30s"]
CMD ["90m", "python", "scripts/hosted/run-job.py"]
