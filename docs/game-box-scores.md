# Game pages

The Games directory has season/date controls and week/calendar navigation.
Upcoming matchups link to a preview. The teams and local start time can
appear while the cached comparison, recent results and head-to-head history
load. A cache miss uses one database call for the header and a second for
the full matchup. Live and completed games use the same `/games/{nhlGameId}`
address.

The detail page has a compact two-row scoreboard followed by Scoring, Team Stats,
Box Score, Game Flow, Shot Map, and Lines. See [App scope](app-simplification.md)
for exact columns and formulas. Tabs and selectors retain shareable URL state.

- Scoring preserves event order with period, time, team, scorer, assists,
  away–home score, and goal type. It is deliberately not sortable.
- Box Score selects one team and either skaters or goalies, with traditional
  totals and available player-game advanced statistics in one sortable table.
- Game Flow offers five-minute xG pressure and cumulative chances. Pressure
  resets at period boundaries. The displayed trend smooths the trailing 30
  seconds, while interactive values retain the exact five-minute totals.
  The SVG arrives with the panel. Tap or hover over a goal marker to read
  the play, or use the time slider's arrow keys to inspect each sample.
  Escape closes the tooltip.
- Team Stats compares all-situations metrics. Mixed-unit rows are not sortable.
- Shot Map shows shots on goal sized by xG. Numbered goals and matching scorer
  buttons open a dismissible details dialog.
- Lines selects team, line type and minimum TOI (All, 5 min or 10 min).

## Queries and coverage

The loader retrieves identity and view availability, then only the selected
view's required package. `getGameBoxScore` groups traditional team totals,
skaters, and goalies under the canonical home and away teams. Advanced queries
can select subsets of team, player, shot, and unit data. Box scores request
all-situations player analytics to populate their advanced columns. Team Stats
reads two team totals alongside all-situations team analytics. Scoring and Game
Flow reuse normalized goals, scorers, assists and a timing marker for each period.
Credits arrive with their goal in the same query. This keeps goalless periods,
shootouts and the final clock. The full event read
remains available. Game Flow and Shot Map also share a single shot dataset.

Game Flow uses stored shots and play-by-play. Its expected goals are descriptive
chance quality, not win probability. Shot maps exclude unmodeled or unlocated
attempts from their density field. Team game and shot coverage includes
playoffs; MoneyPuck player-game and unit files are regular-season only. Team
names use the identity for that season. Missing observations remain unavailable.

`GET /api/games/{id}` returns the traditional box-score contract: 400 for an
invalid identifier, 404 for an unknown game, and generic 503 for database failure.
Advanced packages are consumed directly by Server Components. No page calls NHL
or MoneyPuck while rendering.
