/**
 * Whether the generated teams no longer match the confirmed roster.
 *
 * Team assignments live on the roster rows, so a player removed after teams
 * were generated simply vanishes from their side, and a player who joins
 * afterwards belongs to neither. Either way the two sides stop adding up to
 * the roster, which is the signal that the teams need regenerating.
 *
 * Returns false when no teams exist -- there is nothing to be out of sync with.
 */
export function teamsOutOfSync(
  confirmedCount: number,
  teamACount: number,
  teamBCount: number
): boolean {
  if (teamACount + teamBCount === 0) return false;
  return teamACount + teamBCount !== confirmedCount;
}
