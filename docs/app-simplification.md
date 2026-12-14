# Current app scope

Primary navigation is Games, Standings, Teams, Players, and Search. Home redirects to Games. Light is the first-visit theme; saved dark
preferences remain supported.

Teams opens both statistics tabs in alphabetical order. Advanced Stats
compares 5-on-5 play only, including when following older situation links.
Standings and both Teams statistics views share team colour bars, crests,
sticky names and sortable headers. Single-line data rows use a common height
across the app. Longer content can wrap and grow. On phones, team names
switch to abbreviations and wide tables scroll horizontally.

Players opens on season leaders for points, goals, assists, shots on goal,
hits and goalie wins. Each list shows five players at most. Tied totals
share a rank, with the same tie breakers as Basic Stats at the cutoff.
View all opens the corresponding sortable directory. Basic sorts apply to
all matching players before pagination. Advanced player comparisons are
regular-season only and retain the existing 200-row sample limit.

The basic goalie directory orders columns as Goalie, GP, SV%, GAA,
W, L, OTL, and SO. GAA uses goals against × 3600 / actual ice-time seconds;
SO sums official team splits only when all splits report the value.

Goalie views display games played (GP) without a separate games-started (GS) column.

Player profiles show the season beside the team. Birth, draft, handedness and
size appear in two rows beside the name on desktop and stack below it on phones.
Missing biography fields are omitted.
The phase switch sits beside Career Stats. Statistics appear only in the table. The newest available season is used for a
direct visit or a season outside the career. If only the other phase has
records that year, the header states the gap. Team links use the season and
phase of each row. Unresolved historical codes remain text.

One sortable career table opens newest first. Columns with no recorded values
in that phase are hidden. A missing value in a populated column displays a
dash. Skater rows combine basic
production with 5-on-5 P/60, ixG/60, and xG%; goalie rows add all-situations
GSAx/60 and xGA/60. Advanced data is regular-season only, with unavailable
values shown as dashes. Multi-team rates are computed from summed counts
and ice time rather than averaging team rates.

The Games directory uses season and date controls only. It shows all teams
and game types on the selected date; old team and phase URL parameters no
longer restrict its calendar or results. Games and Today keep the previous
night's schedule until 7 a.m. Pacific (`America/Los_Angeles`). A chosen date
stays selected across the cutoff. Start times use the viewer’s time zone.
Latest results is a secondary text link to the newest
earlier date with a final game and both scores available. It disappears once
today has a final result. A day can contain both completed and scheduled games.
Open a completed or live matchup from its scorecard and a team from its crest.
Scheduled games show the local start time. Open Preview from the card or
the date or time on a team schedule. Crests still open the team profile.
The preview compares the teams and links to their last five results in the
selected season and phase. Head-to-Head summarizes the last ten meetings in
that phase and the current winning streak. The game URL stays the same once play begins.

Games focuses on schedules, scores and results. Open Players for individual
leaders and Standings for league positions. Neither summary appears on Games.

Game detail uses a compact two-row scoreboard with date and result status
above it. Only completed games highlight a winner. Scoring opens first when
play-by-play exists. Goals are grouped by period, with scorer and assist links,
goal type and the running away–home score. Shootout conversions appear separately
without the feed’s placeholder clock or tied score.

Game box scores use Team and Player Type buttons with URL-backed state,
showing one skater or goalie table at a time. Redundant team/box-score
headings and stacked team sections are removed.

Game box scores include sortable all-situations advanced metrics alongside the
traditional totals: ixG, on-ice CF%, and on-ice xG% for skaters; xGA and GSAx for
goalies. Values match the player and team for that game. GSAx uses MoneyPuck xGA
minus MoneyPuck goals against, and unavailable metrics display an em dash.

Game detail tabs are Scoring, Team Stats, Box Score, Game Flow, Shot Map, and
Lines. Nested analytics navigation, summary cards, duplicate player views, and
long definitions are removed. Old advanced-view links map to the new tabs.

Team Stats compares all-situations goals, shots on goal, saves, shot attempts,
CF%, expected goals, high-danger xG, goals above expected, faceoffs won (count
and percentage), hits, blocked shots and penalty minutes. Bars show each team's
share and are omitted for signed differences, missing values and zero totals.
Goals exclude shootout conversions. Saves sum goalie box scores. Mixed-unit rows
are not sortable.
Goals Above Expected uses MoneyPuck goals minus xG. Faceoff share uses recorded
faceoff winners. Hits, blocks, and PIM sum skater box scores; PIM excludes goalie
and bench penalties. Power Play is omitted because opportunities are not stored.

Game Lines uses Team, Line Type and Minimum ice time buttons (All, 5 min,
or 10 min). Its compact sortable
table shows Players, TOI, GF, GA, xG%, CF%, and HD xG%. All recorded 5-on-5
units appear by default. The count shows how many meet the minimum. Lines and
Box Score selections survive switching tabs and reloading. Filtering preserves
space below the controls so shorter results do not pull the page upward.

Shot Map shows both teams’ shots on goal side by side (stacked on mobile).
Larger circles represent higher expected goals. Hollow circles indicate missing
xG. Shots without coordinates are omitted from the rink. Goals are numbered
in game order across both teams. Numbered markers and matching scorer buttons
open the same details dialog, including when markers overlap. Header
totals include modeled attempts, shots on goal, goals, and xG.

Game Flow opens on cumulative chances and has a time slider for both five-minute pressure and cumulative xG.
Arrow keys step between samples. Pressure resets each period and shootouts
are excluded from xG.

Games is the default landing page. Standings
uses official regular-season snapshots, sortable tables, and clickable teams.

Standings puts points beside the sticky team identity. Rank, GP, W, L, OTL,
PTS%, RW, L10, streak, home and away records remain sortable. Scroll horizontally
on phones for the full table. Recent and venue records are shown only when local
results match the official snapshot. See [standings coverage](official-standings.md).

Teams opens on Browse. Division groups use the selected season’s official
standings where available. Team records reflect the selected phase. Use
Basic Stats or Advanced Stats to compare teams. On phones, group links
jump to the corresponding section.

Team profiles open on Overview with up to three completed games, three
upcoming games and five points leaders. Regular-season profiles link to the
dated standings snapshot. Schedule contains the full chronological season,
the next game shortcut and a detailed game log. Roster splits skaters and
goalies. The Hits column follows PIM and counts all situations for the selected club,
season and phase. A dash indicates incomplete box-score coverage.
Lines and Advanced retain separate views. Regular-season line
combinations and advanced roster columns are unavailable in the playoffs.
Sort and filter the entire returned season sample before showing 50 lines or
pairings at a time. The line type, minimum minutes, ordering and page are
shareable URL choices. These changes reuse the loaded rows.

The Teams basic table shows GP, GF, GA, DIFF, SF, SA, S%, SV%, PP%, PK%, FO%, PIM, and Hits,
ordered alphabetically by team name by default. Goals and shots are season totals. The advanced table shows GP, xGF/60, xGA/60, xG%,
CF%, HD xG%, Hits/60 and PDO, ordered by xG%. PDO is 100 times the sum of shooting
and save fractions, using MoneyPuck goals and shots from the selected situation
and phase. Playoff PDO uses summed counts, with missing or zero-denominator
inputs displayed as unavailable.

Conference, Division and Wild Card use direct group links. Season, group and
sort are shareable. Compatible choices persist across seasons. Unsupported
views fall back to League with a notice. Sorting and grouping happen in the
browser from a single season snapshot.

Team S% uses summed skater goals and shots (excluding shootouts); SV% uses summed
goalie saves and shots faced (excluding empty-net goals). FO% uses recorded
faceoff wins divided by recorded draws, rather than averaging player percentages.
Hits and PIM sum box scores; PIM includes skaters and goalies but excludes bench
penalties, as noted in its tooltip. These additional metrics require game coverage
matching season GP, otherwise they display a dash. Matching game counts do not
guarantee every play-by-play event or individual player row is present.

Opening a page no longer requests every visible destination. A deliberate
desktop hover or keyboard focus can prepare a link. A click starts loading the
selected page's assets and data together. Slow transitions show progress while
keeping the current page usable. Scheduled games can show the matchup before
the comparison finishes. Search waits 150 ms after typing, skips an initial
single character and clears old results when the input gets too short.
See [web performance](web-performance.md) for measured tradeoffs and checks.

## Cleanup boundary

Retired homepage dashboards, comparison builders, draft/history/playoff research
workspaces, standalone line rankings, their private APIs, charts, query wrappers,
and tests have been removed. Retired page URLs retain lightweight redirects. Search updates as you type and matches player names, team names and team
abbreviations across seasons. Accents are optional. Team results open the
selected season when it matches, otherwise the latest matching season.
Player results open career history and show up to 50 matches per search.
The metric guide remains a supporting page. Team
and player game-log URLs remain supported. Database tables, migrations, raw
artifacts, ingestion commands, and descriptive builds remain intact pending a
separate database dependency review. Removal from navigation alone is not proof
that stored data is disposable.

The deployed stack is Vercel, Neon, GitHub Actions, and private S3. The unapplied
Lightsail/CodeBuild server proposal has been removed. AWS bootstrap state storage
and hosted archive/backup infrastructure remain supported.
