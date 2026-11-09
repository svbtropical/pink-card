import { and, eq } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { games, gamePlayers } from '../db/schema.js';

export type Database = LibSQLDatabase<typeof schema>;

/**
 * The player a team gets named after. Drawn at random so the armband moves
 * around the squad instead of settling on whoever happens to rate highest --
 * with a rating-based pick the balanced generator, which splits the top two
 * players across the sides, named the same two people every single week.
 */
export function pickCaptain(
  players: { id: number }[],
  rng: () => number = Math.random
): number | null {
  if (players.length === 0) return null;
  return players[Math.floor(rng() * players.length)].id;
}

async function sideOf(database: Database, gameId: number, team: 'A' | 'B'): Promise<{ id: number }[]> {
  return database
    .select({ id: gamePlayers.userId })
    .from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.team, team)));
}

async function sides(database: Database, gameId: number) {
  const [teamA, teamB] = await Promise.all([
    sideOf(database, gameId, 'A'),
    sideOf(database, gameId, 'B'),
  ]);
  return { teamA, teamB };
}

/**
 * Draw a fresh captain for each side. Team A is the home side, team B away.
 *
 * For a newly drawn line-up: the teams are changing anyway, so a new name for
 * each is expected rather than surprising.
 */
export async function assignCaptains(database: Database, gameId: number): Promise<void> {
  const { teamA, teamB } = await sides(database, gameId);

  await database
    .update(games)
    .set({ captainHomeId: pickCaptain(teamA), captainAwayId: pickCaptain(teamB) })
    .where(eq(games.id, gameId));
}

/**
 * Keep the captains valid after a roster change, replacing only the ones that
 * have stopped making sense -- a captain who left the game, or who a swap
 * carried to the other side.
 *
 * Deliberately not a redraw: a removal halfway down the roster should not
 * rename both teams.
 */
export async function repairCaptains(database: Database, gameId: number): Promise<void> {
  const [game] = await database
    .select({ home: games.captainHomeId, away: games.captainAwayId })
    .from(games)
    .where(eq(games.id, gameId));

  if (!game) return;

  const { teamA, teamB } = await sides(database, gameId);

  const homeStillOnA = game.home !== null && teamA.some((p) => p.id === game.home);
  const awayStillOnB = game.away !== null && teamB.some((p) => p.id === game.away);

  if (homeStillOnA && awayStillOnB) return;

  await database
    .update(games)
    .set({
      captainHomeId: homeStillOnA ? game.home : pickCaptain(teamA),
      captainAwayId: awayStillOnB ? game.away : pickCaptain(teamB),
    })
    .where(eq(games.id, gameId));
}
