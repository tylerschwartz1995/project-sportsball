# Advanced analytics

MoneyPuck data is read from PostgreSQL through server-only queries. Current
presentation and metric order are documented in [App scope](app-simplification.md).
The former chart builders, comparisons, and standalone research workspaces
have been removed. Metric definitions remain in table help and the linked
`/analytics/guide` reference page.

## Season tables

`/analytics` supplies the Advanced Stats tabs for Teams and Players, with phase,
situation, and applicable workload controls. Select Detailed (the shareable URL uses
`metrics=detailed`) for additional columns. Standard is the default.

| Table | Standard | Detailed adds |
| --- | --- | --- |
| Teams by club or situation | GP on the directory, xGF/60, xGA/60, xG%, CF%, HD xG%, Hits/60, PDO | FF%, HD xGF/60, HD xGA/60 |
| Skaters | GP, TOI, P/60, ixG/60, xG%, CF%, HD xG%, Hits/60 | xGF/60, xGA/60 |
| Goalies | GP, TOI, GSAx/60, xGA/60, Rebounds/60 | HD, MD and LD GSAx |
| Lines and pairings | GP for the season, TOI, GF, GA, xG%, CF%, HD xG% | xGF, xGA, plus FF% for games or S DIFF, SA, CF, CA, HD xGF and HD xGA for seasons |

Hits are NHL totals across all situations in basic stats, career history,
rosters, logs and box scores. Hits/60 uses regular-season MoneyPuck hits
(`hitsFor` for teams and `I_F_hits` for skaters) and seconds for the same
club and situation. Playoff team summaries lack matching hits, so the rate
is unavailable. Line and pairing records do not attribute hits to joint
ice time. HD xG% uses high-danger xGF divided by high-danger xGF plus xGA
from the same danger category. Missing inputs and zero denominators display dashes.

Player-team splits remain distinct. League player queries select at most 200
qualifying rows by P/60 or GSAx/60; client sorting operates within that sample.
Rates use unrounded seconds. Missing inputs or zero denominators display dashes.
Danger-band GSAx values are totals; rebounds also reflect workload.

Player career tables combine basic history with regular-season advanced data:
5-on-5 P/60, ixG/60, and on-ice xG% for skaters; all-situations GSAx/60 and
xGA/60 for goalies. Team splits are summed before division. No regular-season
advanced values are attached to playoff rows. Career-total metrics require
complete contributing inputs rather than silently reporting partial careers.

## Game data

[Game pages](game-box-scores.md) use selected portions of the game analytics
package. Box-score skaters add ixG, on-ice CF%, and xG% (Detailed adds FF%); goalies add xGA and
GSAx. Team Stats uses all situations. Shot Map shows two xG-weighted heatmaps,
Game Flow has its own tab, and Lines shows compact unit results.

An existing NHL game with no MoneyPuck coverage returns empty advanced arrays;
an unknown game returns null. Team game metrics begin in 2008–09 and cover
both phases; player-game and unit records are regular-season only. Shots begin
in 2007–08. Season summaries begin in 2008–09. See
[MoneyPuck ingestion](moneypuck-season-ingestion.md) for provenance and coverage.

Shares are ratios of summed for/against counts. GSAx is MoneyPuck xGA minus
MoneyPuck goals allowed. Provider totals are kept distinct from official NHL
totals where definitions differ. Coverage notices and MoneyPuck attribution
remain available; no unavailable statistic is filled with zero.
