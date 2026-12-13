# Phase 0 · Sportsball design lab

Open [index.html](index.html) locally in a browser. Keep game.js and game.css alongside it. Team crests use the same NHL image host as the app and fall back to abbreviations offline. The schedule, sample rosters, leaders, results and metrics are illustrative fixtures. Today is fixed at December 12 for comparison. The lab starts on the previous evening's results.

Use the top switcher on any screen to compare the same task.

| Concept | What to evaluate |
| --- | --- |
| A · Sports | Stacked scoreboards, team colours and quick scans |
| B · Analytics | Expected goals beside scores, relative bars on sorted numbers and a desktop sidebar |
| C · Hybrid | Centred scores, quieter typography and editorial hierarchy |

## Phase 0.1 · Games

Concept A keeps the five mobile destinations and uses deeper blue and sentence case. Select a completed game in A or C or the matchup in B for the scoring summary. Use the back link above the scoreboard to return to the selected slate or team schedule.

- Check goals and assists against the sortable skater box score. Switch teams and check goalie saves.
- Drag the Game Flow slider in cumulative and five-minute modes. Compare final cumulative xG with Team Stats.
- Open a numbered goal on Shot Map. Try both forward and defence units with a minimum ice time on Lines.

Each completed fixture derives goals, shots, saves, player scoring and xG from one synthetic shot sequence. Shot locations, ice time, line combinations and other supporting totals are mock values for layout evaluation. The box score includes ten sample skaters and one goalie per team. The prototype uses shot circles and a 30-second chart interval. Production data and metric definitions remain unchanged.

## Walkthrough

1. Find the Montréal–Toronto result. Open it and choose Montréal. Check upcoming games and the sample roster.
2. Open Standings, choose East, sort by wins, then change concepts. The filter and sort should survive.
3. Open Players, sort by goals and switch to Advanced. Returning to Basic should restore goals. Advanced uses a separate ranking for rates. Open Suzuki and follow the team link.
4. Search for Montreal without the accent. Compare with Teams → Montréal. Check both themes.

Check phone and desktop widths. Record the easiest layout for each task and where navigation feels awkward. Browser history, production authentication, complete schedules and persistence are outside this prototype. No favourites are assumed.

## Branch sequence

Each phase starts from the updated `agent/redesign` branch and returns to it via a separately approved PR. Keep `main` unchanged until the final approved integration PR.

0. Prototype comparison and direction selection
1. Shared interface and design tokens
2. Navigation and layout
3. Games
4. Standings
5. Teams and team detail
   - Phase 5.5 covers advanced metrics and hit reporting across views.
6. Player leaders and tables
7. Search
8. Game detail
9. Player profiles
   - Phase 9.5 explores colour palettes before the final review. Prioritize dark mode.
10. Accessibility, interaction and performance review

The lab is for design review only. Production implementation belongs in the existing web app after the direction is selected.

## Review each phase before requesting a merge

For every redesign PR, compare the running app with Concept A, the scope below
and the latest user decisions. Record what was verified, any deliberate
differences and any remaining gaps in the PR. Resolve omissions in the phase
that owns them. Discuss changes to agreed scope with Tyler before moving on.

- Inventory every element on each affected screen. Open every control, including
  collapsed panels, menus, pickers and dialogs. Exercise keyboard, touch and
  return paths. Review loading, empty, error, missing-data and boundary states.
  Record any state that could not be exercised instead of assuming it passed.
- Check visual details as well as interactions. Compare typography, accents,
  density, hierarchy, active states, tap targets and empty or unavailable data.
  Visually inspect changed controls before and after interaction, including
  hover, keyboard focus and selection. For tables, inspect sorted headings,
  arrows and column highlights at narrow widths and after scrolling.
- Check phone and desktop in light and dark themes with populated data.
  Verify keyboard navigation, sorting, filters, URL state and return paths.
- Refresh the local no-login walkthrough with the latest build. Report the
  actual data coverage, checks and PR status. Await approval to merge.

### Scope to check against the prototype and subsequent decisions

| Phase | Review criteria |
| --- | --- |
| 0–2 | Concept A, deep blue, fewer all-caps headings, light and dark themes, shared controls and tables, five persistent destinations, contextual return links. |
| 3 · Games | Today and a secondary Latest results link, season and calendar, date strip, local times, team-coloured accents, stacked scores, records, shots, winner emphasis, scoring and team links, up to three columns on desktop. The approved Games layout omits the prototype’s leader and standings summaries on all devices. |
| 4 · Standings | League, conference, division and supported Playoff Race views, qualification and clinch indicators where reliable, sortable columns, sticky team identity, preserved filters, links to teams. Assess streak and last-ten coverage before adding. |
| 5 · Teams | Browse teams by group, basic and advanced comparisons, team identity and colours, overview with results, upcoming games, leaders and standing, full schedule, roster with skaters and goalies, lines and advanced analysis. |
| 5.5 · Advanced statistics | One consistent set of columns per table for team and player comparisons, team profiles, game analysis, lines and pairings. Use Hits for totals and Hits/60 for advanced comparisons where the source supports it. |
| 6 · Player leaders | Quick leaders, detailed sortable skater and goalie tables, basic and advanced stats, preserve compatible filters and sorts, links to profiles. |
| 7 · Search | Team and player matches as you type, historical players, abbreviations and accent-insensitive names. |
| 8 · Game detail | Scoring first where available, goals and assists, Team Stats next, Box Score, Game Flow, Shot Map and Lines. Compare the Phase 0.1 walkthrough, including both unit types and all qualifying lines without a three-row cap. |
| 9 · Player profiles | Player identity, career seasons, season and playoff context, team links, traditional and supported advanced metrics. |
| 9.5 · Colour palettes | Compare the current palette with alternative dark and light palettes using the same Games, Standings, Players and game charts on desktop and mobile. Check text contrast, team colours, focus, hover, selection, borders and chart legibility. Review side by side before adopting a palette. |
| 10 · Final review | Cross-page usability, responsive layouts, accessibility, theme consistency, performance and regression checks before the integration PR. |

Preserve existing analytics and distinguish regular-season and playoff data.
No favourites unless the product direction changes.

## Phase 9.5 · Palette review

The second local comparison explored Midnight, Carbon and Ice. The selected Hybrid keeps the original background, text palette and navigation in both modes. Shared tables use a quieter active column, a header underline and softer row dividers. The first-round gallery below uses the running app for Current, so regenerating it now includes the selected table styling.

Run the redesign with populated 2024–25 and 2025–26 data and local access to the app. With web dependencies and Playwright Chromium installed, run these commands from the repository root.

```sh
REVIEW_URL=http://127.0.0.1:3195 node docs/redesign/palettes/capture.cjs
node docs/redesign/palettes/contrast.cjs
python3 -m http.server 3193 --bind 127.0.0.1 --directory docs/redesign
```

Open [the comparison](http://127.0.0.1:3193/palettes/). Captures stay local. Use either dropdown to compare Current, Graphite, Spruce and Ink. Select an image for full size. The URL preserves the comparison.

Start with dark Standings to check the focused theme button, hovered second row, team colours and selected column. Check the date controls in Games, muted text on Players and Player profile, then lines and markers in Game Flow and Shot Map. Repeat in light mode and at phone width.

The contrast script checks 27 token pairs per mode against 4.5 for text and 3 for control borders and chart graphics. It reports baseline misses separately. All three candidates passed these sampled pairs. Current control borders fell below 3 on four light surfaces and the raised dark surface. Blended colours, team marks and rink overlays still need visual review. The gallery leaves application defaults unchanged.

## Phase 10 · Final review

Check the five main destinations, team and player details and game logs, game tabs, guide, redirects and unavailable pages. Include direct loads as well as navigation from another page. Confirm the local start time after hydration, then change the date and check it again. Follow links out of game logs and back to the schedule or player. Check empty playoff logs and recent game headings with one appearance.

Use light and dark at 390 and 1280 pixels, with additional layout checks at 320, 768 and 1024. Check contrast and link targets with axe and inspect focus, keyboard, touch and scroll behaviour in the browser. Preserve the compact table layout and avoid full-page horizontal overflow. Record results and remaining limitations in the review PR.
