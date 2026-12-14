"""Publish recent NHL finals without polling live game feeds or rebuilding the archive."""

import uuid
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

import polars as pl
from sqlalchemy import String, cast, func, select, update
from sqlalchemy.dialects.postgresql import insert

from sportsball.clients.nhl.client import NhlClient, ScheduleFetch
from sportsball.clients.nhl.schemas import ScheduleGame
from sportsball.ingestion.orchestration.daily_update import (
    FINAL_GAME_STATES,
    NHL_SEASON_GAME_TYPES,
    DailyUpdateFailed,
    DailyUpdateStep,
    finish_coordinator_run,
    participating_player_ids,
    refresh_profiles,
)
from sportsball.ingestion.orchestration.descriptive import build_descriptive_analytics
from sportsball.ingestion.orchestration.official_player_seasons import build_official_player_seasons
from sportsball.ingestion.orchestration.season_stats import build_season_stats
from sportsball.ingestion.orchestration.standings import ingest_standings
from sportsball.normalization.boxscores import boxscore_frames
from sportsball.normalization.games import schedule_games_frame
from sportsball.normalization.play_by_play import play_by_play_frames
from sportsball.operations.daily_state import coordinating_run, daily_lock, missing_game_ids
from sportsball.persistence.database import session_scope
from sportsball.persistence.models import (
    DailyWork,
    Game,
    GameEvent,
    IngestionRun,
    Player,
    SourcePayload,
    TeamGameStats,
)
from sportsball.persistence.repositories.boxscores import BoxscoreRepository
from sportsball.persistence.repositories.play_by_play import PlayByPlayRepository
from sportsball.persistence.repositories.schedules import ScheduleRepository

PUBLICATION = "completed_publication"


def new_finals(fetched: ScheduleFetch, through: date) -> list[tuple[date, ScheduleGame]]:
    """Compare a single weekly page to stored facts, including yesterday across UTC midnight."""
    candidates = {
        game.id: (day.date, game)
        for day in fetched.schedule.game_week
        if through - timedelta(days=2) <= day.date <= through
        for game in day.games
        if game.game_state in FINAL_GAME_STATES and game.game_type in NHL_SEASON_GAME_TYPES
    }
    if not candidates:
        return []
    boxes = (
        select(func.count())
        .select_from(TeamGameStats)
        .where(TeamGameStats.game_id == Game.id)
        .scalar_subquery()
    )
    events = select(GameEvent.id).where(GameEvent.game_id == Game.id).exists()
    with session_scope() as session:
        complete = set(
            session.scalars(
                select(Game.nhl_id).where(
                    Game.nhl_id.in_(list(candidates)),
                    Game.state.in_(FINAL_GAME_STATES),
                    boxes == 2,
                    events,
                )
            )
        )
    return [value for key, value in candidates.items() if key not in complete]


def _store_final(
    run_id: uuid.UUID,
    anchor: date,
    schedule: ScheduleFetch,
    day: date,
    game: ScheduleGame,
    client: NhlClient,
) -> int:
    """Commit schedule state, both game feeds, provenance and retry marker together."""
    box = client.fetch_boxscore(game.id)
    events = client.fetch_play_by_play(game.id)
    for feed in (box.boxscore, events.play_by_play):
        if (feed.id, feed.season, feed.game_type, feed.game_date) != (
            game.id,
            game.season,
            game.game_type,
            day,
        ) or feed.game_state not in FINAL_GAME_STATES:
            raise ValueError(f"game {game.id} feeds disagree or are not yet final")
    if (box.boxscore.away_team.id, box.boxscore.home_team.id) != (
        game.away_team.id,
        game.home_team.id,
    ):
        raise ValueError(f"game {game.id} teams disagree")
    for side in (box.boxscore.player_stats.away_team, box.boxscore.player_stats.home_team):
        if not (side.forwards or side.defense) or not side.goalies:
            raise ValueError(f"game {game.id} missing player statistics")
    stats = boxscore_frames(box.boxscore)
    plays = play_by_play_frames(events.play_by_play)
    frame = schedule_games_frame(schedule.schedule).filter(pl.col("source_game_id") == game.id)
    with session_scope() as session:
        ScheduleRepository(session).upsert(frame)
        BoxscoreRepository(session).upsert(stats)
        PlayByPlayRepository(session).replace(plays)
        for resource, key, source in (
            ("schedule", anchor.isoformat(), schedule),
            ("boxscore", str(game.id), box),
            ("play_by_play", str(game.id), events),
        ):
            session.execute(
                insert(SourcePayload)
                .values(
                    ingestion_run_id=run_id,
                    provider="nhl",
                    resource_type=resource,
                    source_key=key,
                    checksum=source.checksum,
                    payload=source.payload,
                )
                .on_conflict_do_nothing(constraint="uq_source_payload_identity")
            )
        marker = insert(DailyWork).values(
            dataset=PUBLICATION,
            source_key=str(game.id),
            season_id=game.season,
            status="pending",
            attempts=1,
            run_id=run_id,
            checked_at=datetime.now(UTC),
        )
        session.execute(
            marker.on_conflict_do_update(
                index_elements=[DailyWork.dataset, DailyWork.source_key],
                set_={
                    "status": "pending",
                    "attempts": DailyWork.attempts + 1,
                    "run_id": run_id,
                    "checked_at": marker.excluded.checked_at,
                },
            )
        )
    return (
        2
        + stats.skater_games.height
        + stats.goalie_games.height
        + plays.events.height
        + plays.participants.height
    )


def _pending(through: date) -> dict[int, list[tuple[int, datetime]]]:
    """Resume after a crash even when all box scores are already complete."""
    grouped: dict[int, list[tuple[int, datetime]]] = defaultdict(list)
    with session_scope() as session:
        for season, game_id, checked_at in session.execute(
            select(Game.season_id, Game.nhl_id, DailyWork.checked_at)
            .join(DailyWork, DailyWork.source_key == cast(Game.nhl_id, String))
            .where(
                DailyWork.dataset == PUBLICATION,
                DailyWork.status == "pending",
                Game.state.in_(FINAL_GAME_STATES),
                Game.game_type.in_(NHL_SEASON_GAME_TYPES),
                Game.game_date <= through,
            )
        ).tuples():
            assert checked_at is not None
            grouped[season].append((game_id, checked_at))
    return grouped


def _publish(
    run_id: uuid.UUID,
    through: date,
    client: NhlClient,
    steps: list[DailyUpdateStep],
    expire_cache: Callable[[], None] | None,
) -> int:
    pending = _pending(through)
    if not pending:
        return 0
    for season, games in pending.items():
        if missing_game_ids(season, through):
            raise DailyUpdateFailed(f"season {season} still has incomplete games")
        players = participating_player_ids([key for key, _ in games])
        # A failed later step should not redownload every profile on retry.
        since = max(checked for _, checked in games)
        with session_scope() as session:
            stale = sorted(
                session.scalars(
                    select(Player.nhl_id).where(
                        Player.nhl_id.in_(players),
                        (Player.profile_updated_at.is_(None)) | (Player.profile_updated_at < since),
                    )
                )
            )
        failures: list[str] = []
        refresh_profiles(stale, client, steps, failures, season)
        if failures:
            raise DailyUpdateFailed("; ".join(failures))
        derived = build_season_stats(season, season)
        steps.append(DailyUpdateStep("derived_season_stats", derived.records_processed))
        official = build_official_player_seasons(season, season, player_ids=players)
        steps.append(DailyUpdateStep("official_player_seasons", official.records_processed))
        context = build_descriptive_analytics(history=False, schedule_season=season)
        steps.append(DailyUpdateStep("descriptive_schedule_context", context))
    standings = ingest_standings(through, client, latest_available=True)
    steps.append(DailyUpdateStep("official_standings", standings.teams_processed))
    if expire_cache is not None:
        expire_cache()
    keys = [str(key) for games in pending.values() for key, _ in games]
    with session_scope() as session:
        session.execute(
            update(DailyWork)
            .where(
                DailyWork.dataset == PUBLICATION,
                DailyWork.source_key.in_(keys),
            )
            .values(status="succeeded", run_id=run_id, published_at=datetime.now(UTC))
        )
    return len(keys)


def run_completed_games(
    through: date,
    client: NhlClient,
    *,
    expire_cache: Callable[[], None] | None = None,
) -> int:
    """Check the schedule once. Leave full-run health and discovery cursors independent."""
    anchor = through - timedelta(days=2)
    with daily_lock():
        with session_scope() as session:
            parent = IngestionRun(
                job_name="completed_games",
                status="running",
                parameters={"run_date": through.isoformat(), "coordination_version": 1},
            )
            session.add(parent)
            session.flush()
            run_id = parent.id
        steps: list[DailyUpdateStep] = []
        failures: list[str] = []
        with coordinating_run(run_id):
            try:
                schedule = client.fetch_schedule(anchor)
                for day, game in new_finals(schedule, through):
                    try:
                        count = _store_final(run_id, anchor, schedule, day, game, client)
                        steps.append(DailyUpdateStep("completed_game", count))
                    except Exception as error:
                        failures.append(f"game {game.id}: {error}")
                published = _publish(run_id, through, client, steps, expire_cache)
            except Exception as error:
                finish_coordinator_run(run_id, steps, failures=[*failures, str(error)])
                raise
            finish_coordinator_run(run_id, steps, failures=failures)
            if failures:
                raise DailyUpdateFailed("; ".join(failures))
            return published
