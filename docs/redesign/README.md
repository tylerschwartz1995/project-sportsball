# Phase 0 · Sportsball design lab

Open [index.html](index.html) locally in a browser. It works offline and has no connection to the app or database. The five days, twelve teams, ten players, records and expected goals are illustrative fixtures. Today is fixed at December 12 for comparison. The lab starts on the previous evening's results.

Use the top switcher on any screen to compare the same task.

| Concept | What to evaluate |
| --- | --- |
| A · Sports | Stacked scoreboards, team colours and quick scans |
| B · Analytics | Expected goals beside scores, relative bars on sorted numbers and a desktop sidebar |
| C · Hybrid | Centred scores, quieter typography and editorial hierarchy |

## Walkthrough

1. Find the Montréal–Toronto result. Open it and choose Montréal. Check upcoming games and the sample roster.
2. Open Standings, choose East, sort by wins, then change concepts. The filter and sort should survive.
3. Open Players, sort by goals and switch to Advanced. The goals sort should remain. Open Suzuki and follow the team link.
4. Search for Montreal without the accent. Compare with Teams → Montréal. Check both themes.

Check phone and desktop widths. Record the easiest layout for each task and where navigation feels awkward. Browser history, production authentication, complete schedules, full game pages and persistence are outside this prototype. No favourites are assumed.

## Branch sequence

Each phase starts from the updated `agent/redesign` branch and returns to it via a separately approved PR. Keep `main` unchanged until the final approved integration PR.

0. Prototype comparison and direction selection
1. Shared interface and design tokens
2. Navigation and layout
3. Games
4. Standings
5. Teams and team detail
6. Player leaders and tables
7. Search
8. Game detail
9. Player profiles
10. Accessibility, interaction and performance review

The lab is for design review only. Production implementation belongs in the existing web app after the direction is selected.
