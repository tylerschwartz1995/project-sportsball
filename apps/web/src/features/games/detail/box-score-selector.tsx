"use client";

import type { MoneyPuckSkaterGameSituation, MoneyPuckGoalieGameSituation } from "@/contracts/advanced-game";
import type { GameBoxScoreTeam } from "@/contracts/game";
import { useUrlChoice } from "@/components/ui/use-shareable-state";
import { GameChoices } from "./game-choices";
import { GoalieTable, SkaterTable } from "./sections";

const sides = ["away", "home"] as const;
const playerTypes = ["skaters", "goalies"] as const;

export function BoxScoreSelector({ awayTeam, homeTeam, seasonId, skaterSituations, goalieSituations }: {
  awayTeam: GameBoxScoreTeam;
  homeTeam: GameBoxScoreTeam;
  seasonId: number;
  skaterSituations: MoneyPuckSkaterGameSituation[];
  goalieSituations: MoneyPuckGoalieGameSituation[];
}) {
  const [side, setSide] = useUrlChoice("boxTeam", sides, "away");
  const [type, setType] = useUrlChoice("boxType", playerTypes, "skaters");
  const team = side === "away" ? awayTeam : homeTeam;
  return <section className="mt-6 min-w-0" aria-label="Game box score">
    <div className="game-choices">
      <GameChoices label="Team" value={side} onChange={setSide}
        options={[["away", awayTeam.abbreviation], ["home", homeTeam.abbreviation]]} />
      <GameChoices label="Player Type" value={type} onChange={setType}
        options={[["skaters", "Skaters"], ["goalies", "Goalies"]]} />
    </div>
    <div key={`${side}:${type}`}>
      {team[type].length === 0 ? (
        <p className="workspace-empty-state">No {type} recorded for {team.name}.</p>
      ) : type === "skaters"
        ? <SkaterTable advanced={skaterSituations} players={team.skaters} seasonId={seasonId} team={team} />
        : <GoalieTable advanced={goalieSituations} players={team.goalies} seasonId={seasonId} team={team} />}
    </div>
  </section>;
}
