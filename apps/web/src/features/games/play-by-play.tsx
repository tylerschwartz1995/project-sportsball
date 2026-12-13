import { Fragment } from "react";
import Link from "@/components/ui/exploration-link";

import { TeamLogo } from "@/features/teams/team-logo";
import type { GameTeamSummary } from "@/contracts/game";
import type {
  GamePlayByPlay,
  PlayByPlayEvent,
  PlayByPlayPlayer,
} from "@/contracts/play-by-play";

export function GamePlayByPlayView({
  data,
  awayTeam,
  homeTeam,
  seasonId,
}: {
  data: GamePlayByPlay;
  awayTeam: GameTeamSummary;
  homeTeam: GameTeamSummary;
  seasonId: number;
}) {
  const periods = new Map<number, { label: string; goals: PlayByPlayEvent[] }>();
  for (const event of data.events) {
    const number = event.periodNumber;
    if (number < 1) continue;
    if (!periods.has(number)) {
      const label = event.periodType === "SO" ? "Shootout"
        : number > 4 ? `${number - 3}OT`
        : ["First period", "Second period", "Third period", "Overtime"][number - 1];
      periods.set(number, { label, goals: [] });
    }
    if (event.typeDescription === "goal") periods.get(number)!.goals.push(event);
  }
  if (!periods.size) return <p className="workspace-empty-state">Scoring details are unavailable.</p>;

  return (
    <section id="scoring" aria-label="Scoring summary" className="game-scoring">
      {Array.from(periods, ([number, { label, goals }]) => (
        <section key={number}>
          <h2>{label}</h2>
          {goals.length === 0 && <p>No goals recorded</p>}
          <ol>
            {goals.map(goal => {
              const club = goal.ownerTeam;
              const shootout = goal.periodType === "SO";
              const assists = goal.players.filter(player =>
                player.role === "primary_assist" || player.role === "secondary_assist"
              ).sort((a, b) => a.role.localeCompare(b.role));
              const strength = strengthLabel(goal, awayTeam, homeTeam);
              return (
                <li key={goal.sourceEventId}>
                  <span className="goal-clock">{shootout ? "SO" : goal.timeInPeriod}</span>
                  {club ? (
                    <Link className="goal-club" href={`/teams/${club.nhlTeamId}?season=${seasonId}`} aria-label={club.name}>
                      <TeamLogo {...club} size="tiny" decorative />
                      <span>{club.abbreviation}</span>
                    </Link>
                  ) : <span>—</span>}
                  <div className="goal-players">
                    <strong><PlayerLink player={playerForRole(goal, "scorer")} seasonId={seasonId} /></strong>
                    {!shootout && (
                      <div>
                        {assists.length ? <span className="sr-only">Assists </span> : "Unassisted"}
                        {assists.map((player, index) => (
                          <Fragment key={player.role}>
                            {index > 0 && " · "}
                            <PlayerLink player={player} seasonId={seasonId} />
                          </Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="goal-type" title={shootout ? undefined : strength ?? undefined}>
                    {shootout ? (goal.shotType ? humanize(goal.shotType) : null) : goalTypeLabel(goal, awayTeam, homeTeam)}
                  </span>
                  <strong className="goal-score">
                    {shootout ? "Goal" : <><span className="sr-only">{awayTeam.abbreviation} </span>{goal.awayScore ?? "—"}–<span className="sr-only">{homeTeam.abbreviation} </span>{goal.homeScore ?? "—"}</>}
                  </strong>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </section>
  );
}

function PlayerLink({
  player,
  seasonId,
}: {
  player: PlayByPlayPlayer | undefined;
  seasonId: number;
}) {
  if (!player) {
    return <span className="text-[var(--muted)]">Unavailable</span>;
  }

  const name = player.name ?? "Unknown player";
  return player.nhlPlayerId === null ? (
    <span className="text-[var(--muted)]">{name}</span>
  ) : (
    <Link
      href={`/players/${player.nhlPlayerId}?season=${seasonId}`}
      className="text-[var(--foreground-soft)] transition hover:text-[var(--accent)]"
    >
      {name}
    </Link>
  );
}

function playerForRole(
  event: PlayByPlayEvent,
  role: string,
): PlayByPlayPlayer | undefined {
  return event.players.find((player) => player.role === role);
}

function goalTypeLabel(
  goal: PlayByPlayEvent,
  awayTeam: GameTeamSummary,
  homeTeam: GameTeamSummary,
): string {
  const strength = strengthLabel(goal, awayTeam, homeTeam)
    ?.replace(/Power play · .*/, "PP")
    .replace(/Short-handed · .*/, "SH")
    .replace("Empty net", "EN");
  const shot = goal.shotType ? humanize(goal.shotType) : null;
  return [strength, shot].filter(Boolean).join(" · ") || "—";
}

function strengthLabel(
  event: PlayByPlayEvent,
  awayTeam: GameTeamSummary,
  homeTeam: GameTeamSummary,
): string | null {
  if (!event.situationCode || !/^\d{4}$/.test(event.situationCode)) {
    return null;
  }

  const [awayGoalie, awaySkaters, homeSkaters, homeGoalie] =
    event.situationCode.split("").map(Number);
  const ownerIsHome = event.ownerTeam?.nhlTeamId === homeTeam.nhlTeamId;
  const ownerIsAway = event.ownerTeam?.nhlTeamId === awayTeam.nhlTeamId;

  if (!ownerIsHome && !ownerIsAway) {
    return null;
  }

  const opponentGoalie = ownerIsHome ? awayGoalie : homeGoalie;
  if (opponentGoalie === 0) {
    return "Empty net";
  }

  const forSkaters = ownerIsHome ? homeSkaters : awaySkaters;
  const againstSkaters = ownerIsHome ? awaySkaters : homeSkaters;
  return forSkaters === againstSkaters
    ? `${forSkaters}-on-${againstSkaters}`
    : forSkaters > againstSkaters
      ? `Power play · ${forSkaters}-on-${againstSkaters}`
      : `Short-handed · ${forSkaters}-on-${againstSkaters}`;
}

function humanize(value: string): string {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}
