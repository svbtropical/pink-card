import { and, eq } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { games, gamePlayers, users } from '../db/schema.js';
import { pickCaptain } from './teams.js';

export type Database = LibSQLDatabase<typeof schema>;

async function sideOf(database: Database, gameId: number, team: 'A' | 'B') {
  return database
    .select({
      id: gamePlayers.userId,
      technique: users.technique,
      stamina: users.stamina,
      positioning: users.positioning,
    })
    .from(gamePlayers)
    .innerJoin(users, eq(gamePlayers.userId, users.id))
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.team, team)));
}

/**
 * Re-derive both captains from whoever is currently on each side.
 *
 * Teams are named after their captain, and a captain can stop being valid in
 * three ways: the roster changed under them, a swap moved them to the other
 * side, or the teams were regenerated. Rather than patching each case this
 * recomputes from the current state, so the stored captains always point at
 * someone who is actually on that side.
 *
 * Team A is the home side, team B the away side. A side with nobody on it
 * gets a null captain, which every consumer renders as the plain "Equipo A".
 */
export async function recomputeCaptains(database: Database, gameId: number): Promise<void> {
  const [teamA, teamB] = await Promise.all([
    sideOf(database, gameId, 'A'),
    sideOf(database, gameId, 'B'),
  ]);

  await database
    .update(games)
    .set({
      captainHomeId: pickCaptain(teamA),
      captainAwayId: pickCaptain(teamB),
    })
    .where(eq(games.id, gameId));
}
