"""Materialize NHL-published player seasons from retained profile payloads."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select, update

from sportsball.clients.nhl.schemas import PlayerProfileResponse
from sportsball.normalization.official_player_seasons import (
    official_player_season_frames,
)
from sportsball.persistence.database import session_scope
from sportsball.persistence.models import IngestionRun, SourcePayload
from sportsball.persistence.repositories.official_player_seasons import (
    OfficialPlayerSeasonRepository,
)
from sportsball.reference.seasons import season_ids_in_range


@dataclass(frozen=True)
class OfficialPlayerSeasonBuildResult:
    """Summary of one official player-season materialization."""

    run_id: uuid.UUID
    start_season: int
    end_season: int
    skaters_processed: int
    goalies_processed: int

    @property
    def records_processed(self) -> int:
        """Return all official team-split rows written."""
        return self.skaters_processed + self.goalies_processed


def build_official_player_seasons(
    start_season: int,
    end_season: int,
    *,
    player_ids: list[int] | None = None,
) -> OfficialPlayerSeasonBuildResult:
    """Normalize retained NHL profile season totals for an inclusive range."""
    season_ids = season_ids_in_range(start_season, end_season)
    with session_scope() as session:
        run = IngestionRun(
            job_name="build_official_player_seasons",
            status="running",
            parameters={
                "start_season": start_season,
                "end_season": end_season,
                "player_ids": player_ids,
            },
        )
        session.add(run)
        session.flush()
        run_id = run.id

    try:
        profiles = _latest_profiles(player_ids)
        normalized = official_player_season_frames(profiles, season_ids)
        with session_scope() as session:
            skaters_processed, goalies_processed = OfficialPlayerSeasonRepository(session).replace(
                season_ids,
                skaters=normalized.skaters,
                goalies=normalized.goalies,
                player_ids=player_ids,
            )
            session.execute(
                update(IngestionRun)
                .where(IngestionRun.id == run_id)
                .values(
                    status="succeeded",
                    records_processed=skaters_processed + goalies_processed,
                    finished_at=datetime.now(UTC),
                )
            )
    except Exception as error:
        with session_scope() as session:
            session.execute(
                update(IngestionRun)
                .where(IngestionRun.id == run_id)
                .values(
                    status="failed",
                    error_message=str(error),
                    finished_at=datetime.now(UTC),
                )
            )
        raise

    return OfficialPlayerSeasonBuildResult(
        run_id=run_id,
        start_season=start_season,
        end_season=end_season,
        skaters_processed=skaters_processed,
        goalies_processed=goalies_processed,
    )


def _latest_profiles(player_ids: list[int] | None) -> list[PlayerProfileResponse]:
    # Keep archived revisions in PostgreSQL instead of transferring and decoding
    # every version of every profile during each season rebuild.
    query = (
        select(SourcePayload.source_key, SourcePayload.payload)
        .where(SourcePayload.resource_type == "player_profile")
        .distinct(SourcePayload.source_key)
        .order_by(
            SourcePayload.source_key, SourcePayload.fetched_at.desc(), SourcePayload.id.desc()
        )
    )
    if player_ids is not None:
        query = query.where(SourcePayload.source_key.in_([str(key) for key in player_ids]))
    profiles: list[PlayerProfileResponse] = []
    with session_scope() as session:
        for key, payload in session.execute(query).tuples():
            profile = PlayerProfileResponse.model_validate(payload)
            if key != str(profile.player_id):
                raise ValueError(f"profile source keys do not match payloads: {key}")
            profiles.append(profile)
    if player_ids is not None and len(profiles) != len(set(player_ids)):
        raise ValueError("cannot replace player splits without all requested profiles")
    return profiles
