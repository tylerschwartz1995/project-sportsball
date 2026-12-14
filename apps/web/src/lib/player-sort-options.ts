export const skaterSortOptions = [
  { value: "points", label: "Points" },
  { value: "goals", label: "Goals" },
  { value: "assists", label: "Assists" },
  { value: "games", label: "Games played" },
  { value: "plusMinus", label: "Plus/minus" },
  { value: "penaltyMinutes", label: "Penalty minutes" },
  { value: "shotsOnGoal", label: "Shots" },
  { value: "powerPlayPoints", label: "Power-play points" },
  { value: "hits", label: "Hits" },
  { value: "name", label: "Player name" },
] as const;

export const goalieSortOptions = [
  { value: "savePercentage", label: "Save percentage" },
  { value: "wins", label: "Wins" },
  { value: "games", label: "Games played" },
  { value: "losses", label: "Losses" },
  { value: "overtimeLosses", label: "Overtime losses" },
  { value: "goalsAgainst", label: "Goals against" },
  { value: "saves", label: "Saves" },
  { value: "goalsAgainstAverage", label: "Goals-against average" },
  { value: "shutouts", label: "Shutouts" },
  { value: "name", label: "Player name" },
] as const;
