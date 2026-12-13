# Official NHL standings

The pipeline stores NHL-published standings snapshots separately from
`team_season_stats`. The official rows preserve provider rankings and historical
rule-era fields; the derived table remains the reproducible Polars aggregation
used for analytics.

Ingest any published date:

```bash
uv run --project pipeline --frozen sportsball ingest-official-standings 2006-04-18
```

Backfill the final regular-season snapshot for every stored season in an
inclusive range:

```bash
uv run --project pipeline --frozen sportsball \
  backfill-official-standings 20052006 20252026
```

The historical coordinator derives each snapshot date from the last stored
regular-season game. A season that already has a snapshot is skipped, making
the job safely resumable. Use `--max-seasons N` for a bounded run.

## Identity and replacement rules

The standings response identifies teams by abbreviation rather than numeric
NHL team ID. Each row is mapped through `team_seasons`, so the abbreviation in
effect during that season resolves to the correct canonical team and franchise
lineage. Unknown abbreviations fail the whole snapshot rather than silently
creating a potentially incorrect team.

All rows for a date are validated and normalized with Polars before the
existing date is replaced transactionally. Raw JSON, checksum, fetch time, and
ingestion-run status are retained in the shared audit tables.

`official_standings_snapshots` includes:

- games played, wins, losses, ties, overtime losses, and points;
- regulation wins, regulation-plus-overtime wins, and shootout results;
- goals for, goals against, goal differential, and percentages;
- league, conference, division, and wildcard ranks;
- conference/division labels and clinch indicators.

## Website presentation

League shows every team. Conference and Division show one group at a time.
Playoff Race retains the wildcard URL. For the selected conference, show
the top three teams in each division, then the remaining teams in one Wild
Card section. Rank and sort within each section. Keep the cutoff below the
second wild card only when the two qualifiers appear first in rank order.
Show it only when both conferences have two divisions with published first,
second and third seeds and consecutive wild-card ranks starting at one.
All-zero rankings cannot establish a race. The line below rank two is meaningful
only in qualifying order. D and WC indicate current positions. Official clinch
or elimination codes take precedence and are explained above the table.

Points sort descending by default. Team links preserve the selected season and
return context. L10, Home and Away use W–L–OTL and sort by points percentage.
L10 counts up to ten completed games. Streak counts consecutive wins, regulation
losses or overtime/shootout losses, sorted by run length. Both use game start
time and NHL game ID, newest first. Only local completed regular-season games
through the published date count. Show a dash for unavailable records or when
GP or W–L–OTL do not match the snapshot. No results means no streak.

## Opening-season percentages

The NHL may omit points and win percentages for teams with zero games played.
These values remain null through validation, normalization, storage, and the web
query contract; missing percentages are not converted to zero. Teams with games
played must still provide both percentages. Migration `20260930_0029` permits
these undefined values without changing existing snapshots.
