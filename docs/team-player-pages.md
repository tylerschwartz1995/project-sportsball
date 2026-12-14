# Team and player pages

The current feature inventory is maintained in [App scope](app-simplification.md).

## Routes and controls

- `/teams` opens on Browse. Basic Stats and Advanced Stats show sortable
  comparisons with season and phase controls.
- `/standings` uses one official regular-season snapshot per season. Grouping
  and sorting reuse it locally and keep shareable URLs.
- `/teams/{id}` opens on Overview with Schedule, Roster, Lines and Advanced tabs.
  Lines sorts the full filtered sample before showing 50 combinations per page.
- `/players` opens on Leaders. Basic Stats applies name, player type and position
  filters automatically. Sorting covers all matching players before showing
  50 per page. Sorting and paging update the URL locally. Advanced Stats
  retains its own set of filters.
- `/players/{id}`: identity, compact biography, and a single season-history
  table with a phase switch and career-total footer.
- `/teams/{id}/games` and `/players/{id}/games` sort and page the selected season
  and phase locally. Recent form stays in chronological display order, with
  the newest game first, regardless of the table order.

`/search` finds historical and current players, clubs and team abbreviations. The
former comparison page redirects into the current app. There
are no player comparison builders, profile trend charts, or card/table modes.

## Statistical grains

Team rosters use official team splits. A traded player's contribution stays
with the selected club. Regular-season roster reads join the matching club,
season and player at 5-on-5 for skaters or all situations for goalies.
Missing advanced data leaves the official row intact.
Player directory totals combine teams within a season
and phase. Player histories read the all-time NHL summary archive and add
normalized fallback rows only for missing season/phase/kind keys. Never add
overlapping historical and detailed totals twice.

Team identities join `team_seasons` for the requested season. Profiles include
schedule-only future seasons where available. Biography can be incomplete for
historical players even when their season records exist.

Game logs start from traditional appearances and left-join advanced metrics.
Missing MoneyPuck observations produce dashes, not zero or missing games.
Goalie appearance filters exclude dressed backups with no participation.
Rates use summed numerators and denominators, never averages of percentages.
Career totals require complete inputs for each displayed metric.

Directories, profiles, and JSON endpoints use the server-only PostgreSQL query
layer. No rendering request contacts an upstream sports provider. See
[Advanced analytics](advanced-analytics.md) for phase and source boundaries.
