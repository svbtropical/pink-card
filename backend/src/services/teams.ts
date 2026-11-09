/**
 * Team generation algorithms.
 * - generateRandomTeams: Fisher-Yates shuffle, split at ceil(N/2).
 * - generateBalancedTeams: Shuffle, sort by globalRating desc, greedy assign
 *   to minimize mean globalRating difference between teams.
 */

import { computeGlobalRating } from '../lib/rating.js';

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function generateRandomTeams(playerIds: number[]): [number[], number[]] {
  const shuffled = shuffle(playerIds);
  const mid = Math.ceil(shuffled.length / 2);
  return [shuffled.slice(0, mid), shuffled.slice(mid)];
}

export type RatedPlayer = {
  id: number;
  technique: number;
  stamina: number;
  positioning: number;
};

/**
 * Generate balanced teams minimizing mean globalRating difference.
 * Algorithm: shuffle for randomness among same-rating players, sort by
 * globalRating descending, then greedily assign each player to the team
 * with lower total globalRating (smaller team on tie).
 */
export function generateBalancedTeams(
  players: RatedPlayer[]
): [RatedPlayer[], RatedPlayer[]] {
  const shuffled = shuffle(players);
  const sorted = shuffled.sort(
    (a, b) =>
      computeGlobalRating(b.technique, b.stamina, b.positioning) -
      computeGlobalRating(a.technique, a.stamina, a.positioning)
  );

  const teamA: RatedPlayer[] = [];
  const teamB: RatedPlayer[] = [];
  let sumA = 0;
  let sumB = 0;

  const targetSizeA = Math.ceil(players.length / 2);

  for (const player of sorted) {
    const g = computeGlobalRating(player.technique, player.stamina, player.positioning);
    if (teamA.length >= targetSizeA) {
      teamB.push(player);
      sumB += g;
    } else if (teamB.length >= players.length - targetSizeA) {
      teamA.push(player);
      sumA += g;
    } else {
      if (sumA < sumB || (sumA === sumB && teamA.length <= teamB.length)) {
        teamA.push(player);
        sumA += g;
      } else {
        teamB.push(player);
        sumB += g;
      }
    }
  }

  return [teamA, teamB];
}

/**
 * The player a team gets named after: the highest rated on the side, with
 * ties broken by lowest id so regenerating the same side keeps the same name.
 */
export function pickCaptain(players: RatedPlayer[]): number | null {
  let best: RatedPlayer | null = null;
  let bestRating = -Infinity;

  for (const player of players) {
    const rating = computeGlobalRating(player.technique, player.stamina, player.positioning);
    if (rating > bestRating || (rating === bestRating && best !== null && player.id < best.id)) {
      best = player;
      bestRating = rating;
    }
  }

  return best?.id ?? null;
}
