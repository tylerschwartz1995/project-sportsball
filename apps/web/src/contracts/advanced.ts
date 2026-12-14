import type { TeamIdentity } from "@/contracts/team";

export type MoneyPuckTeamSituation = {
  situation: string;
  gamesPlayed: number;
  iceTimeSeconds: number;
  pdo?: number | null;
  hitsPer60?: number | null;
  highDangerExpectedGoalsFor?: number | null;
  highDangerExpectedGoalsAgainst?: number | null;
  highDangerExpectedGoalsPercentage?: number | null;
  expectedGoalsPercentage: number | null;
  corsiPercentage: number | null;
  fenwickPercentage: number | null;
  expectedGoalsFor: number | null;
  expectedGoalsAgainst: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  shotAttemptsFor: number | null;
  shotAttemptsAgainst: number | null;
};

export type MoneyPuckTeamSeason = {
  seasonId: number;
  team: TeamIdentity;
  situations: MoneyPuckTeamSituation[];
};
