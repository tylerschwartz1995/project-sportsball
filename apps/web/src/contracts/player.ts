import type { TeamIdentity } from "@/contracts/team";

export type PlayerProfile = {
  id: number;
  nhlPlayerId: number;
  name: string;
  position: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  heightInInches: number | null;
  weightInPounds: number | null;
  shootsCatches: string | null;
  isActive: boolean | null;
  sweaterNumber: number | null;
  draftYear: number | null;
  draftTeamAbbreviation: string | null;
  draftRound: number | null;
  draftOverallPick: number | null;
};

export type SkaterSeasonSummary = {
  kind: "skater";
  nhlPlayerId: number;
  name: string;
  position: string | null;
  birthCity: string | null;
  birthStateProvince: string | null;
  birthCountry: string | null;
  seasonId: number;
  gameType: number;
  gamesPlayed: number;
  teamsPlayedFor: number;
  teams: TeamIdentity[];
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  penaltyMinutes: number;
  powerPlayGoals: number;
  powerPlayPoints?: number | null;
  shotsOnGoal: number;
  hits: number;
  blockedShots: number;
  timeOnIceSeconds: number | null;
};

export type GoalieSeasonSummary = {
  kind: "goalie";
  nhlPlayerId: number;
  name: string;
  position: string | null;
  birthCity: string | null;
  birthStateProvince: string | null;
  birthCountry: string | null;
  seasonId: number;
  gameType: number;
  gamesPlayed: number;
  teamsPlayedFor: number;
  teams: TeamIdentity[];
  gamesStarted: number;
  wins: number;
  losses: number;
  overtimeLosses: number;
  goalsAgainst: number;
  shotsAgainst: number;
  saves: number;
  savePercentage: number | null;
  shutouts?: number | null;
  timeOnIceSeconds: number;
};

/** Only the fields the basic stats table renders or sorts. */
type DirectoryIdentity = {
  nhlPlayerId: number;
  name: string;
  position: string | null;
  teams: Pick<TeamIdentity, "nhlTeamId" | "name" | "abbreviation">[];
  gamesPlayed: number;
};

export type DirectorySkater = DirectoryIdentity & Pick<SkaterSeasonSummary,
  "kind" | "goals" | "assists" | "points" | "plusMinus" | "penaltyMinutes" |
  "shotsOnGoal" | "powerPlayPoints" | "hits"
>;

export type DirectoryGoalie = DirectoryIdentity & Pick<GoalieSeasonSummary,
  "kind" | "wins" | "losses" | "overtimeLosses" | "goalsAgainst" | "saves" |
  "savePercentage" | "shutouts" | "timeOnIceSeconds"
>;

export type DirectoryPlayer = DirectorySkater | DirectoryGoalie;

export type PlayerSeasonIndex = {
  seasonId: number;
  skaters: SkaterSeasonSummary[];
  goalies: GoalieSeasonSummary[];
};

export type PlayerDetail = {
  profile: PlayerProfile;
  skaterSeasons: SkaterSeasonSummary[];
  goalieSeasons: GoalieSeasonSummary[];
};
