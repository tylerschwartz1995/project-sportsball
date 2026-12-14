import Link from "@/components/ui/exploration-link";
import { SortableHeader } from "@/components/ui/sortable-header";
import { SortableTable } from "@/components/ui/sortable-table";
import { TableScroll } from "@/components/ui/table-scroll";
import type { GameSummary } from "@/contracts/game";
import type { StandingsEntry } from "@/contracts/standings";
import type { TeamSeasonDetail } from "@/contracts/team";
import { LocalGameTime } from "@/features/games/local-game-time";
import { TeamLogo } from "../team-logo";
import {
  gameResult,
  gameStateLabel,
  isCompletedGame,
} from "../team-full-schedule";
import { formatSnapshotDate } from "@/features/standings/directory/logic";

function Match({ game, id }: { game: GameSummary; id: number }) {
  const home = game.homeTeam.nhlTeamId === id;
  const team = home ? game.homeTeam : game.awayTeam;
  const opponent = home ? game.awayTeam : game.homeTeam;
  const completed = isCompletedGame(game);
  const status = gameStateLabel(game.state);
  const result = completed ? gameResult(game, id) : status;
  const phase = game.gameType === 3 ? "playoffs" : "regular";
  const date = new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(game.gameDate + "T00:00:00Z"));
  const href =
    completed || status === "Live" || game.state === "FUT" || game.state === "PRE"
      ? `/games/${game.nhlGameId}?phase=${phase}`
      : `/games?season=${game.seasonId}&date=${game.gameDate}`;
  return (
    <li className="team-match">
      <Link
        href={href}
        className="team-match-date"
        aria-label={`${date} · ${opponent.name}`}
      >
        {date}
      </Link>
      <Link
        className="team-opponent"
        href={`/teams/${opponent.nhlTeamId}?season=${game.seasonId}&phase=${phase}`}
        aria-label={`${home ? "Home vs" : "Away at"} ${opponent.name}`}
      >
        <TeamLogo {...opponent} size="tiny" decorative />
        <span>{home ? "vs" : "@"}</span>
        <strong className="opponent-long">{opponent.name}</strong>
        <strong className="opponent-short">{opponent.abbreviation}</strong>
      </Link>
      <Link className="team-match-result" href={href}>
        {completed ? (
          <>
            <b data-result={result}>{result}</b>
            {team.score}–{opponent.score}
            {game.lastPeriodType === "OT" || game.lastPeriodType === "SO"
              ? " " + game.lastPeriodType
              : ""}
          </>
        ) : status === "Scheduled" ? (
          <LocalGameTime value={game.startTimeUtc} />
        ) : (
          status
        )}
        <span aria-hidden="true">›</span>
      </Link>
    </li>
  );
}

export function TeamOverview({
  detail,
  games,
  standing,
  phase,
}: {
  detail: TeamSeasonDetail;
  games: GameSummary[];
  standing?: StandingsEntry;
  phase: "regular" | "playoffs";
}) {
  const { team, seasonId, skaters } = detail;
  const recent = games.filter(isCompletedGame).slice(-3).reverse();
  const upcoming = games
    .filter((game) => !["FINAL", "OFF"].includes(game.state))
    .slice(0, 3);
  const leaders = skaters.filter((player) => player.points != null).slice(0, 5);
  const base = `/teams/${team.nhlTeamId}?season=${seasonId}&phase=${phase}`;
  const division = standing?.divisionName;
  const standingsParams = new URLSearchParams({ season: String(seasonId) });
  if (division && standing.divisionRank) {
    standingsParams.set("view", "division");
    standingsParams.set("group", division + " Division");
  }
  return (
    <>
      {standing && (
        <div className="team-standing">
          <Link href={`/standings?${standingsParams}`}>
            {division && standing.divisionRank
              ? `#${standing.divisionRank} in ${division}`
              : `#${standing.leagueRank} in the league`}{" "}
            →
          </Link>
          <span>As of {formatSnapshotDate(standing.snapshotDate)}</span>
        </div>
      )}
      <div className="team-overview">
        <div>
          <section>
            <h2>
              Recent games{" "}
              <Link href={base + "&view=schedule"}>Full schedule →</Link>
            </h2>
            {recent.length ? (
              <ul>
                {recent.map((game) => (
                  <Match key={game.id} game={game} id={team.nhlTeamId} />
                ))}
              </ul>
            ) : (
              <p className="workspace-empty-state">
                No completed games for this selection.
              </p>
            )}
          </section>
          {upcoming.length > 0 && (
            <section>
              <h2>
                Upcoming games <small>Local time</small>
              </h2>
              <ul>
                {upcoming.map((game) => (
                  <Match key={game.id} game={game} id={team.nhlTeamId} />
                ))}
              </ul>
            </section>
          )}
        </div>
        <section>
          <h2>
            Points leaders <Link href={base + "&view=skaters"}>Roster →</Link>
          </h2>
          {leaders.length ? (
            <SortableTable defaultSortKey="points">
              <TableScroll aria-label="Top scorers">
                <table className="workspace-table team-leaders">
                  <thead>
                    <tr>
                      <SortableHeader
                        label="Player"
                        sortKey="player"
                        align="left"
                        defaultDirection="asc"
                      />
                      <SortableHeader label="GP" sortKey="games" />
                      <SortableHeader label="G" sortKey="goals" />
                      <SortableHeader label="A" sortKey="assists" />
                      <SortableHeader label="PTS" sortKey="points" />
                    </tr>
                  </thead>
                  <tbody>
                    {leaders.map((player) => (
                      <tr key={player.nhlPlayerId}>
                        <td>
                          <Link
                            href={`/players/${player.nhlPlayerId}?season=${seasonId}&phase=${phase}`}
                          >
                            {player.name}
                          </Link>
                        </td>
                        <td>{player.gamesPlayed}</td>
                        <td>{player.goals ?? "—"}</td>
                        <td>{player.assists ?? "—"}</td>
                        <td>{player.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </SortableTable>
          ) : (
            <p className="workspace-empty-state">
              No player scoring data available.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
