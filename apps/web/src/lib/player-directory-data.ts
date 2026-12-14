import type { DirectoryPlayer, DirectorySkater } from "@/contracts/player";

export const directoryPageSize = 50;

// A full skater season has about a thousand rows. Keep each team once and
// put like values together so the response compresses well. A single block
// also avoids making React deserialize thousands of individual prop values.
type Team = DirectorySkater["teams"][number];
type Column = Exclude<keyof DirectorySkater, "kind" | "teams">;
type SkaterTable = {
  teams: Record<number, Team>;
  teamIds: number[][];
  columns: { [Key in Column]: DirectorySkater[Key][] };
};

export function packDirectory(players: DirectoryPlayer[]) {
  // Skip the extra encoding for a single page or a much smaller goalie list.
  if (players.length <= directoryPageSize || !players.every(player => player.kind === "skater")) return players;
  const teams: Record<number, Team> = {};
  const table: SkaterTable = {
    teams,
    teamIds: players.map(player => player.teams.map(team => {
      teams[team.nhlTeamId] = team;
      return team.nhlTeamId;
    })),
    columns: {
      nhlPlayerId: players.map(p => p.nhlPlayerId),
      name: players.map(p => p.name),
      position: players.map(p => p.position),
      gamesPlayed: players.map(p => p.gamesPlayed),
      goals: players.map(p => p.goals),
      assists: players.map(p => p.assists),
      points: players.map(p => p.points),
      plusMinus: players.map(p => p.plusMinus),
      penaltyMinutes: players.map(p => p.penaltyMinutes),
      shotsOnGoal: players.map(p => p.shotsOnGoal),
      powerPlayPoints: players.map(p => p.powerPlayPoints ?? null),
      hits: players.map(p => p.hits),
    },
  };
  return JSON.stringify(table);
}

export function unpackDirectory(data: ReturnType<typeof packDirectory>): DirectoryPlayer[] {
  if (typeof data !== "string") return data;
  const { teams, teamIds, columns }: SkaterTable = JSON.parse(data);
  return columns.nhlPlayerId.map((nhlPlayerId, i): DirectorySkater => ({
    kind: "skater",
    nhlPlayerId,
    name: columns.name[i],
    position: columns.position[i],
    teams: teamIds[i].map(id => teams[id]),
    gamesPlayed: columns.gamesPlayed[i],
    goals: columns.goals[i],
    assists: columns.assists[i],
    points: columns.points[i],
    plusMinus: columns.plusMinus[i],
    penaltyMinutes: columns.penaltyMinutes[i],
    shotsOnGoal: columns.shotsOnGoal[i],
    powerPlayPoints: columns.powerPlayPoints[i],
    hits: columns.hits[i],
  }));
}
