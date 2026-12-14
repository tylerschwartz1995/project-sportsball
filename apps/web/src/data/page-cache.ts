import "server-only";

import { seasonRead, trackedCache } from "@/data/shared-cache";

import { listScheduleSeasons, listSeasons } from "@/data/seasons";

import { getStandings } from "@/data/standings";
import { getTeamGameLog } from "@/data/game-logs";
import { listTeamScheduleSeasonIds } from "@/data/games";
import {
  getTeamIdentityForSeason,
  getTeamSeasonDetail,
  getTeamSeasonProfile,
  listTeamSeasonIds,
  listTeamsBySeason,
  listTeamRecords,
} from "@/data/teams";

const REFERENCE_DATA_SECONDS = 3_600;
const ACTIVE_DATA_SECONDS = 300;

/** Shared page reads with lifetimes aligned to the documented API policy. */
export const listCachedSeasons = trackedCache(
  listSeasons,
  ["page-seasons-v1"],
  { revalidate: REFERENCE_DATA_SECONDS, tags: ["seasons"] },
);

export const listCachedScheduleSeasons = trackedCache(
  listScheduleSeasons,
  ["page-schedule-seasons-v1"],
  { revalidate: REFERENCE_DATA_SECONDS, tags: ["seasons"] },
);

export const getCachedStandings = seasonRead(
  "page-standings-v3", getStandings, (season) => season, ["standings"],
);

export const listCachedTeamRecords = seasonRead(
  "page-team-records-v1", listTeamRecords, (season) => season, ["teams"],
);

export const listCachedTeamsBySeason = seasonRead(
  "page-teams-by-season-v3", listTeamsBySeason, (season) => season, ["teams"],
);

export const listCachedTeamSeasonIds = trackedCache(
  listTeamSeasonIds,
  ["page-team-season-ids-v1"],
  { revalidate: ACTIVE_DATA_SECONDS, tags: ["teams", "seasons"] },
);

export const listCachedTeamScheduleSeasonIds = trackedCache(
  listTeamScheduleSeasonIds,
  ["page-team-schedule-season-ids-v1"],
  { revalidate: ACTIVE_DATA_SECONDS, tags: ["teams", "games", "seasons"] },
);

export const getCachedTeamSeasonProfile = seasonRead(
  "page-team-season-profile-v3", getTeamSeasonProfile, (_, season) => season, ["teams", "games"],
);

export const getCachedTeamSeasonDetail = seasonRead(
  "page-team-season-detail-v5", getTeamSeasonDetail, (_, season) => season, ["teams", "players", "games", "statistics"],
);

export const getCachedTeamIdentityForSeason = seasonRead(
  "page-team-identity-v1", getTeamIdentityForSeason, (_, season) => season, ["teams", "seasons"],
);

export const getCachedTeamGameLog = seasonRead(
  "page-team-game-log-v2", getTeamGameLog, (_, season) => season, ["teams", "games"],
);
