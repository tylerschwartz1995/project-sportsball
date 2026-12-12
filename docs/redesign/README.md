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
3. Open Players, sort by goals and switch to Advanced. The goals sort should remain. Open Suzuki and follow the team link.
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
6. Player leaders and tables
7. Search
8. Game detail
9. Player profiles
10. Accessibility, interaction and performance review

The lab is for design review only. Production implementation belongs in the existing web app after the direction is selected.
