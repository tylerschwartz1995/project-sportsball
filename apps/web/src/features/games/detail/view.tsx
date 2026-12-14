import { MatchupOverview } from "./matchup-overview";
import { GameAnalysisPanel } from "../game-analysis-panels";
import { Suspense } from "react";
import { GameFlowChart } from "@/features/charts/lazy-charts";
import { buildGameFlow } from "@/lib/game-flow";
import { GamesReady } from "../recent-page";
import { GamePanels, GamePanelReady } from "./game-panels";
import { GamePlayByPlayView } from "@/features/games/play-by-play";
import type { loadGamePage } from './loader';
import { GameFrame } from "./game-frame";
import { BoxScoreSelector } from "./box-score-selector";

type PageData = Awaited<ReturnType<typeof loadGamePage>>;
export function GamePageView(data: PageData) {
  const { game, tabs, view, matchup } = data;
  const away = game.awayTeam.score;
  const home = game.homeTeam.score;
  const panel = matchup ? <Preview game={game} matchup={matchup} /> : <GameContent {...data} />;
  const details = data.streamPanel ? (
    <Suspense fallback={<p role="status" className="workspace-empty-state">Loading game details…</p>}>
      {panel}
    </Suspense>
  ) : panel;
  function division(side: "home" | "away") {
    if (!matchup) return null;
    const label = <Division matchup={matchup} side={side} />;
    return data.streamPanel ? <Suspense fallback={null}>{label}</Suspense> : label;
  }
  return (
    <GameFrame game={game} awayDivision={division("away")} homeDivision={division("home")}>
      {!matchup && tabs.length === 0 ? (
        <p className="workspace-empty-state">
          Game details are unavailable.
        </p>
      ) : null}
      {tabs.length > 0 ? (
        <GamePanels tabs={tabs} view={view}
          revision={[game.nhlGameId, game.state, away, home, game.lastPeriodType, ...tabs.map(tab => tab.id)].join(":")}>
          {details}
        </GamePanels>
      ) : details}
    </GameFrame>
  );
}

type PreviewData = { matchup: NonNullable<PageData["matchup"]> };

async function Division({ matchup, side }: PreviewData & { side: "away" | "home" }) {
  const name = (await matchup)[side].division;
  return name ? <span>{name}</span> : null;
}

async function Preview({ game, matchup }: PreviewData & Pick<PageData, "game">) {
  return <><MatchupOverview game={game} matchup={await matchup} /><GamesReady /></>;
}

async function GameContent({ content, game, view, hasBoxScore }: PageData) {
  if (!content) return <GamesReady />;
  const [advanced, playByPlay, boxScore, teamTotals] = await content;
  const gameFlow = view === "game-flow" ? buildGameFlow({ shots: advanced?.shots ?? [], events: playByPlay.events,
    awayTeam: game.awayTeam, homeTeam: game.homeTeam }) : null;
  return <>
        {view === "scoring" ? (
          <GamePlayByPlayView
            data={playByPlay}
            awayTeam={game.awayTeam}
            homeTeam={game.homeTeam}
            seasonId={game.seasonId}
          />
        ) : null}

        {view === "game-flow" ? (
          gameFlow ? <GameFlowChart flow={gameFlow} /> : (
            <p className="workspace-game-flow-unavailable">
              Game Flow is unavailable for this game. MoneyPuck modeled-shot
              coverage begins in 2007–08 and occasionally excludes individual games.
            </p>
          )
        ) : null}

        {view === "box-score" && hasBoxScore && boxScore ? (
          <BoxScoreSelector skaterSituations={advanced?.skaterSituations ?? []} goalieSituations={advanced?.goalieSituations ?? []} awayTeam={boxScore.awayTeam} homeTeam={boxScore.homeTeam} seasonId={game.seasonId} />
        ) : view === "box-score" ? (
          <div className="mt-10 rounded-2xl border border-[color-mix(in_srgb,var(--warning)_42%,var(--border))] bg-[var(--warning-soft)] p-6 text-[var(--warning)]">
            The player box score is not available yet.
          </div>
        ) : null}

        {(view === "team-stats" || view === "lines" || view === "shot-map") ? (
          advanced ? <GameAnalysisPanel data={advanced} view={view} teamTotals={teamTotals} /> : <p className="mt-6 text-[var(--muted)]">Data is unavailable for this game.</p>
        ) : null}
    <GamePanelReady />
  </>;
}
