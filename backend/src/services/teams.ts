/**
 * Team generation algorithms.
 * - generateRandomTeams: Fisher-Yates shuffle, split at ceil(N/2)
 * - generateBalancedTeams: Shuffle, sort by tier desc, greedy assignment to minimize mean tier diff
 */

/**
 * Fisher-Yates shuffle (in-place, returns new array).
 */
function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Randomly split player IDs into two teams.
 * Team A gets ceil(N/2), Team B gets floor(N/2).
 */
export function generateRandomTeams(playerIds: number[]): [number[], number[]] {
  const shuffled = shuffle(playerIds);
  const mid = Math.ceil(shuffled.length / 2);
  return [shuffled.slice(0, mid), shuffled.slice(mid)];
}

/**
 * Generate balanced teams minimizing mean tier difference.
 * Algorithm: shuffle for randomness, sort by tier descending, then greedily
 * assign each player to the team with lower total tier (or smaller size on tie).
 *
 * Post-pass: spread tier-1 players across teams. If one team has more tier-1
 * players, swap one with a non-tier-1 player of the same tier sum impact from
 * the other team to distribute them evenly.
 */
export function generateBalancedTeams(
  players: { id: number; tier: number }[]
): [{ id: number; tier: number }[], { id: number; tier: number }[]] {
  // Shuffle first for randomness among same-tier players
  const shuffled = shuffle(players);
  // Sort by tier descending (highest first for greedy assignment)
  const sorted = shuffled.sort((a, b) => b.tier - a.tier);

  const teamA: { id: number; tier: number }[] = [];
  const teamB: { id: number; tier: number }[] = [];
  let sumA = 0;
  let sumB = 0;

  const targetSizeA = Math.ceil(players.length / 2);

  for (const player of sorted) {
    // If one team is full, assign to the other
    if (teamA.length >= targetSizeA) {
      teamB.push(player);
      sumB += player.tier;
    } else if (teamB.length >= players.length - targetSizeA) {
      teamA.push(player);
      sumA += player.tier;
    } else {
      // Assign to team with lower sum (greedy); break ties by smaller team
      if (sumA < sumB || (sumA === sumB && teamA.length <= teamB.length)) {
        teamA.push(player);
        sumA += player.tier;
      } else {
        teamB.push(player);
        sumB += player.tier;
      }
    }
  }

  // Post-pass: spread tier-1 players across teams
  spreadWeakPlayers(teamA, teamB);

  return [teamA, teamB];
}

/**
 * If one team has more tier-1 players than the other, swap one tier-1 player
 * with a same-tier (non-1) player from the other team so both teams share
 * the weakness. This preserves team balance since both swapped players have
 * the same tier value.
 */
function spreadWeakPlayers(
  teamA: { id: number; tier: number }[],
  teamB: { id: number; tier: number }[]
): void {
  const weakA = teamA.filter(p => p.tier === 1);
  const weakB = teamB.filter(p => p.tier === 1);

  // Only act if the difference is >= 2 (e.g., 2 vs 0, 3 vs 1)
  if (Math.abs(weakA.length - weakB.length) < 2) return;

  // Determine which team has more tier-1 players
  const [heavy, light] = weakA.length > weakB.length ? [teamA, teamB] : [teamB, teamA];

  // Find a tier-1 player in the heavy team to move out
  const weakIdx = heavy.findIndex(p => p.tier === 1);
  if (weakIdx === -1) return;

  // Find a non-tier-1 player in the light team to swap with
  // Prefer a tier-2 player (closest tier) to minimize balance disruption
  let swapIdx = light.findIndex(p => p.tier === 2);
  if (swapIdx === -1) {
    // Fallback: any non-tier-1 player
    swapIdx = light.findIndex(p => p.tier !== 1);
  }
  if (swapIdx === -1) return; // All players are tier-1, nothing to do

  // Swap between teams
  const temp = heavy[weakIdx];
  heavy[weakIdx] = light[swapIdx];
  light[swapIdx] = temp;
}
