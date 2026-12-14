import { Fragment } from "react";
import type { GameSummary } from "@/contracts/game";

type Format = "integer" | "rate" | "percent";
type Row = [string, number | null, number | null, Format, boolean?];

function display(n: number | null, format: Format) {
  if (n === null) return "—";
  return format === "percent"
    ? (n * 100).toFixed(1) + "%"
    : n.toFixed(format === "rate" ? 2 : 0);
}

export function Comparison({
  game,
  rows,
  records,
}: {
  game: GameSummary;
  rows: Row[];
  records?: [string, string];
}) {
  return (
    <div className="data-table-shell">
      <table className="reference-team-comparison w-full table-fixed">
        <colgroup>
          <col style={{ width: "29%" }} />
          <col />
          <col style={{ width: "29%" }} />
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              data-away
              data-team-code={game.awayTeam.abbreviation}
            >
              {game.awayTeam.abbreviation}
            </th>
            <th scope="col">
              <span className="sr-only">Metric</span>
            </th>
            <th scope="col" data-team-code={game.homeTeam.abbreviation}>
              {game.homeTeam.abbreviation}
            </th>
          </tr>
        </thead>
        <tbody>
          {records && (
            <tr>
              <td>{records[0]}</td>
              <th scope="row">Record</th>
              <td>{records[1]}</td>
            </tr>
          )}
          {rows.map(([label, a, b, format, bars = true]) => {
            return (
              <Fragment key={label}>
                <tr>
                  <td>{display(a, format)}</td>
                  <th scope="row">{label}</th>
                  <td>{display(b, format)}</td>
                </tr>
                {a !== null && b !== null && a + b > 0 && bars && (
                  <tr className="game-share" aria-hidden="true">
                    <td colSpan={3}>
                      <div>
                        <span
                          data-away
                          data-team-code={game.awayTeam.abbreviation}
                          style={{ width: `${(100 * a) / (a + b)}%` }}
                        />
                        <span
                          data-team-code={game.homeTeam.abbreviation}
                          style={{ width: `${(100 * b) / (a + b)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
