"""Exercise the game-night coordinator with real transactions and recorded NHL feeds."""

import json
import os
import uuid
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any

import httpx
import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateSchema, DropSchema
from test_nhl_standings import _standings_payload

from sportsball.clients.nhl.client import NhlClient
from sportsball.ingestion.orchestration import season_stats
from sportsball.ingestion.orchestration.completed_games import PUBLICATION, run_completed_games
from sportsball.ingestion.orchestration.daily_update import DailyUpdateFailed
from sportsball.operations import daily_state
from sportsball.persistence import database
from sportsball.persistence.database import session_scope
from sportsball.persistence.models import (
    Base,
    DailyWork,
    Franchise,
    Game,
    GameEvent,
    IngestionRun,
    OfficialStandingsSnapshot,
    ScheduleGameContext,
    SourcePayload,
    TeamGameStats,
    TeamSeasonStats,
)

pytestmark = pytest.mark.skipif(
    os.getenv("SPORTSBALL_RUN_DATABASE_TESTS") != "1", reason="isolated PostgreSQL required"
)
TODAY = date(2025, 10, 8)
GAME = 2025020001


@pytest.fixture(autouse=True)
def isolated(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    # Give all worker connections a private schema, even for real NHL IDs.
    schema = f"finals_{uuid.uuid4().hex}"
    engine = create_engine(database.engine.url, connect_args={"options": f"-csearch_path={schema}"})
    with database.engine.begin() as conn:
        conn.execute(CreateSchema(schema))
    try:
        Base.metadata.create_all(engine)
        monkeypatch.setattr(
            database, "session_factory", sessionmaker(engine, expire_on_commit=False)
        )
        monkeypatch.setattr(season_stats, "engine", engine)
        monkeypatch.setattr(daily_state, "engine", engine)
        with session_scope() as session:
            session.add_all(
                [
                    Franchise(id=33, current_name="Florida Panthers"),
                    Franchise(id=11, current_name="Chicago Blackhawks"),
                ]
            )
        yield
    finally:
        engine.dispose()
        with database.engine.begin() as conn:
            conn.execute(DropSchema(schema, cascade=True))


class Feeds:
    def __init__(self) -> None:
        fixtures = Path(__file__).parent / "fixtures"
        self.box: dict[str, Any] = json.loads((fixtures / "nhl_boxscore_modern.json").read_text())
        self.events: dict[str, Any] = json.loads(
            (fixtures / "nhl_play_by_play_modern.json").read_text()
        )
        self.calls: list[str] = []
        self.state = "FINAL"

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        self.calls.append(path)
        if path == "/schedule/2025-10-06":
            game = {**self.box, "gameState": self.state, "startTimeUTC": "2025-10-07T23:00:00Z"}
            games = [
                game,
                {**game, "id": GAME + 1, "gameState": "LIVE"},
                {**game, "id": GAME + 2, "gameType": 1},
            ]
            return httpx.Response(
                200, json={"numberOfGames": 3, "gameWeek": [{"date": "2025-10-07", "games": games}]}
            )
        if path == f"/gamecenter/{GAME}/boxscore":
            return httpx.Response(200, json=self.box)
        if path == f"/gamecenter/{GAME}/play-by-play":
            return httpx.Response(200, json=self.events)
        if path.startswith("/player/"):
            return httpx.Response(
                200,
                json={
                    "playerId": int(path.split("/")[2]),
                    "firstName": {"default": "Test"},
                    "lastName": {"default": "Player"},
                },
            )
        if path == "/standings-season":
            return httpx.Response(
                200,
                json={
                    "seasons": [
                        {
                            "id": 20252026,
                            "standingsStart": "2025-10-01",
                            "standingsEnd": "2026-04-10",
                        }
                    ]
                },
            )
        if path == "/standings/2025-10-08":
            payload = _standings_payload()
            for row, abbr in zip(payload["standings"], ("CHI", "FLA"), strict=True):
                row.update(date="2025-10-08", seasonId=20252026, teamAbbrev={"default": abbr})
            return httpx.Response(200, json=payload)
        raise AssertionError(f"unexpected request: {path}")


@pytest.fixture
def feeds() -> Iterator[tuple[Feeds, NhlClient]]:
    source = Feeds()
    with httpx.Client(base_url="https://nhl.test", transport=httpx.MockTransport(source)) as http:
        yield source, NhlClient(client=http, request_interval_seconds=0)


def test_only_completed_games_and_noop_recheck(feeds: tuple[Feeds, NhlClient]) -> None:
    source, client = feeds
    invalidations: list[bool] = []
    source.state = "CRIT"
    assert run_completed_games(TODAY, client, expire_cache=lambda: invalidations.append(True)) == 0
    assert source.calls == ["/schedule/2025-10-06"]
    source.state = "FINAL"
    assert run_completed_games(TODAY, client, expire_cache=lambda: invalidations.append(True)) == 1
    source.state = "OFF"
    source.calls.clear()
    assert run_completed_games(TODAY, client, expire_cache=lambda: invalidations.append(True)) == 0
    assert source.calls == ["/schedule/2025-10-06"]
    assert invalidations == [True]
    with session_scope() as session:
        assert list(session.scalars(select(Game.nhl_id))) == [GAME]
        for model in (
            TeamGameStats,
            TeamSeasonStats,
            ScheduleGameContext,
            OfficialStandingsSnapshot,
        ):
            assert session.scalar(select(func.count()).select_from(model)) == 2
        assert session.scalar(select(GameEvent.id)) is not None
        assert (
            session.scalar(select(IngestionRun.id).where(IngestionRun.job_name == "daily_update"))
            is None
        )
        profiles = list(
            session.scalars(
                select(IngestionRun).where(IngestionRun.job_name == "ingest_player_profile")
            )
        )
        assert len(profiles) == 4
        assert len({p.parent_run_id for p in profiles}) == 1 and profiles[0].parent_run_id
        work = session.get(DailyWork, (PUBLICATION, str(GAME)))
        assert work and work.status == "succeeded" and work.published_at


@pytest.mark.parametrize("problem", ["live", "wrong game", "empty", "incomplete lineup"])
def test_reject_partial_snapshots(feeds: tuple[Feeds, NhlClient], problem: str) -> None:
    source, client = feeds
    if problem == "live":
        source.events["gameState"] = "LIVE"
    elif problem == "wrong game":
        source.box["id"] = GAME + 2
    elif problem == "incomplete lineup":
        source.box["playerByGameStats"]["homeTeam"]["goalies"] = []
    else:
        source.events["plays"] = []
    with pytest.raises(DailyUpdateFailed):
        run_completed_games(TODAY, client)
    with session_scope() as session:
        for model in (Game, TeamGameStats, GameEvent, DailyWork, SourcePayload):
            assert session.scalar(select(func.count()).select_from(model)) == 0
        assert session.scalar(select(IngestionRun.status)) == "failed"


def test_recover_after_cache_failure_without_redownloading(feeds: tuple[Feeds, NhlClient]) -> None:
    source, client = feeds

    def offline() -> None:
        raise RuntimeError("cache unavailable")

    with pytest.raises(RuntimeError, match="cache unavailable"):
        run_completed_games(TODAY, client, expire_cache=offline)
    with session_scope() as session:
        work = session.get(DailyWork, (PUBLICATION, str(GAME)))
        assert work and work.status == "pending"
    source.calls.clear()
    assert run_completed_games(TODAY, client, expire_cache=lambda: None) == 1
    assert source.calls == ["/schedule/2025-10-06", "/standings-season", "/standings/2025-10-08"]


def test_playoff_final_keeps_playoff_phase(feeds: tuple[Feeds, NhlClient]) -> None:
    source, client = feeds
    source.box["gameType"] = source.events["gameType"] = 3
    assert run_completed_games(TODAY, client) == 1
    with session_scope() as session:
        assert list(session.scalars(select(TeamSeasonStats.game_type))) == [3, 3]
        assert session.scalar(select(ScheduleGameContext.game_id)) is None


def test_lock_prevents_duplicate_calls_and_recovers_abandoned_audit(
    feeds: tuple[Feeds, NhlClient],
) -> None:
    source, client = feeds
    with session_scope() as session:
        session.add(
            IngestionRun(
                job_name="completed_games", status="running", parameters={"coordination_version": 1}
            )
        )
    with daily_state.daily_lock(), pytest.raises(daily_state.IngestionBusy):
        run_completed_games(TODAY, client)
    assert not source.calls
    with session_scope() as session:
        assert session.scalar(select(IngestionRun.status)) == "failed"


def test_incomplete_season_preserves_previous_totals(
    feeds: tuple[Feeds, NhlClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    _, client = feeds
    monkeypatch.setattr(
        "sportsball.ingestion.orchestration.completed_games.missing_game_ids",
        lambda season, through: {GAME + 3},
    )
    with pytest.raises(DailyUpdateFailed, match="incomplete games"):
        run_completed_games(TODAY, client)
    with session_scope() as session:
        assert session.scalar(select(TeamSeasonStats.id)) is None
        work = session.get(DailyWork, (PUBLICATION, str(GAME)))
        assert work and work.status == "pending"
