# Sportsball interface

The shared interface follows the Sports concept from the [design lab](redesign/README.md). Light is the first-visit default;
saved dark preferences remain supported. Primary navigation is Games, Standings,
Teams, Players, Search. Basic and Advanced Stats are adjacent views in Teams and Players.

Use semantic colors from `apps/web/src/styles/tokens.css`: white surfaces and a
soft gray canvas in light mode, graphite surfaces in dark mode, restrained blue
selection accents. Use the deep blue `--masthead` with `--on-masthead` for the header, and opaque `--selection` with `--accent` for active controls. Sorted headings use an accent underline. Sorted values use the foreground colour on a faint opaque tint. Keep row dividers subtle and playoff cut lines distinct. Selected tabs also use a bottom rule. Keep focus rings inside clipped controls. Keep theme switching accessible and persistent.

The root stylesheet imports shared and feature rules in a deliberate cascade.
`reference.css` contains the current reference-site treatment; feature styles
provide layouts and chart geometry. Preserve the cascade when consolidating CSS.

Use the native system sans-serif and monospace stacks in `foundations.css` and
tabular numerals in tables. Page headings use 800 weight and sentence or title
case. Use the shared 8, 12 and 16px spacing steps for related controls and
sections. Controls use a 44px minimum height with 8px corners. Panel corners
use the 10px panel radius. Keep numeric rows compact and separators quiet.
Statistics tables generally use 16px text. Team directory basic/advanced tables
share compact 13px type (11px at narrower desktop widths) so their columns fit.
Do not apply that density globally on desktop. Phone tables use 13px text,
compact rows, sticky identities, and contained horizontal scrolling. Keep tabs
and filters visible instead of adding column-group selectors. Team names may
use abbreviations on phones, with full accessible link names. Player names never wrap. Identity columns
align left; numeric headers and cells share alignment. Highlight the active sort.

Prefer useful tables over decorative summary cards or redundant headings.
Controls have visible labels and consistent sizing; filters update immediately.
Same-page sorting/filtering should preserve scroll position. Below 768px, keep all five
destinations fixed along the bottom and leave room for the device safe area.
On wider screens the header stays visible while scrolling. Use the originating
page name for return links and restore its filters and scroll position. Horizontal table overflow, where
needed, stays inside the table rather than widening the document.

On Games, stack the away team above the home team. Align scores to the right,
emphasize the winner, and show records and shots below the names. The side
column carries status and local time. Keep the two team links independent
of the game link. Pair each crest with a decorative team-coloured stripe.
Use the shared team palette, lighten accents in dark mode and use the muted
theme colour when a team code has no mapping. Use one column on phones and up to three on desktop. Keep the full width for scores, including while loading.

Calendar View replaces the week strip while open. Distinguish dates from game
counts, disable dates outside season coverage and keep off-days selectable.
Escape returns focus to the calendar control. On off-days link directly to
the nearest available game days within the season.

Game tabs are separated from the scoreboard. Scoring and Game Flow do not repeat
the active tab's heading. Box Score and Lines use grouped buttons.
Shot maps use light ice in both themes and a shared scale for circle sizes.
Larger circles indicate higher xG.

Inspect populated desktop/mobile layouts and both themes when finalizing visual
changes. See [regression checklist](desktop-ux-regression.md).

### Readability and return paths

Use at least 3:1 contrast for control boundaries against their surrounding surfaces and 4.5:1 for normal text. Underline inline source links. Give neighbouring scorer and assist links at least 24px of height. Game logs use the shared return link, a single page title and section headings. When a phase has no games, explain the empty state and omit the recent results strip and table.
