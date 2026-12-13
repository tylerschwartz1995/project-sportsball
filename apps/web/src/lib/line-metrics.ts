export function highDangerShare(row: {
  highDangerExpectedGoalsFor: number | null;
  highDangerExpectedGoalsAgainst: number | null;
}) {
  const { highDangerExpectedGoalsFor: created, highDangerExpectedGoalsAgainst: allowed } = row;
  if (created == null || allowed == null || created + allowed <= 0) return null;
  return created / (created + allowed);
}
