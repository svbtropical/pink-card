/**
 * Whether the generated teams need regenerating after a roster change.
 *
 * Team assignments live on the roster rows themselves, so a removed player
 * disappears from their side and from the confirmed count at the same time --
 * the two sides simply shrink. That means there are two distinct symptoms:
 *
 * - someone joined after the teams were drawn, so they carry no assignment
 *   and the sides no longer add up to the roster;
 * - someone was taken off one side, leaving it short of the other.
 *
 * A one-player difference is not a symptom: an odd roster can only ever be
 * split that way, and 4v4 out of a former 5v4 is perfectly playable.
 *
 * Returns false when no teams exist -- there is nothing to be out of sync with.
 */
export function teamsOutOfSync(
  confirmedCount: number,
  teamACount: number,
  teamBCount: number
): boolean {
  if (teamACount + teamBCount === 0) return false;
  if (teamACount + teamBCount !== confirmedCount) return true;
  return Math.abs(teamACount - teamBCount) > 1;
}
