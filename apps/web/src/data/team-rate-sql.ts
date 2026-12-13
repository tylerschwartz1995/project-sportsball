// Both team views use the same source and denominators for each phase.
export const seasonTeamRates = `
        (stats.metrics->>'hitsFor')::double precision AS hits,
        100 * (stats.goals_for / NULLIF((stats.metrics->>'shotsOnGoalFor')::double precision, 0)
          + 1 - stats.goals_against / NULLIF((stats.metrics->>'shotsOnGoalAgainst')::double precision, 0)) AS pdo`;

// Playoff game summaries do not report situation-specific hits.
export const playoffTeamRates = `
        NULL::double precision AS hits,
        CASE WHEN COUNT(*) = COUNT(stats.shots_on_goal_for)
          AND COUNT(*) = COUNT(stats.shots_on_goal_against)
          AND COUNT(*) = COUNT(stats.goals_for) AND COUNT(*) = COUNT(stats.goals_against)
        THEN 100 * (SUM(stats.goals_for) / NULLIF(SUM(stats.shots_on_goal_for), 0)
          + 1 - SUM(stats.goals_against) / NULLIF(SUM(stats.shots_on_goal_against), 0)) END AS pdo`;
