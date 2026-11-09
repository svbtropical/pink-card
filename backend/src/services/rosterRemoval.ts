import { and, asc, count, eq } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { games, gamePlayers } from '../db/schema.js';
import { recomputeCaptains } from './captains.js';

export type Database = LibSQLDatabase<typeof schema>;

export type RemovalResult =
  | { found: false }
  | {
      found: true;
      wasConfirmed: boolean;
      /** Confirmed count *before* the removal, so callers can detect threshold drops. */
      prevConfirmedCount: number;
      /** Set when a waitlisted player took the freed slot. */
      promotedUserId: number | null;
      gameFormat: string;
    };

/**
 * Take a player off a game's roster, promoting the first waitlisted player
 * into the freed slot and closing any gaps in the waitlist numbering.
 *
 * Shared by the self-service leave route and the admin remove route so both
 * paths behave identically. Deliberately does NOT check the game's status --
 * that policy differs between callers.
 */
export async function removePlayerFromGame(
  database: Database,
  gameId: number,
  userId: number
): Promise<RemovalResult> {
  const result = await database.transaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, userId)));

    if (!entry) {
      return { found: false as const };
    }

    const [game] = await tx.select().from(games).where(eq(games.id, gameId));

    const [{ confirmedCount }] = await tx
      .select({ confirmedCount: count() })
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));

    const prevConfirmedCount = Number(confirmedCount);

    await tx.delete(gamePlayers).where(eq(gamePlayers.id, entry.id));

    let promotedUserId: number | null = null;

    if (entry.status === 'confirmed') {
      const [firstWaitlisted] = await tx
        .select()
        .from(gamePlayers)
        .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'waitlisted')))
        .orderBy(asc(gamePlayers.waitlistPosition))
        .limit(1);

      if (firstWaitlisted) {
        promotedUserId = firstWaitlisted.userId;
        await tx
          .update(gamePlayers)
          .set({ status: 'confirmed', waitlistPosition: null })
          .where(eq(gamePlayers.id, firstWaitlisted.id));
      }
    }

    // Renumber whatever waitlist is left. Runs for both branches: removing a
    // waitlisted player used to leave a hole in the numbering (#1, #3, ...).
    const remainingWaitlisted = await tx
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'waitlisted')))
      .orderBy(asc(gamePlayers.waitlistPosition));

    for (let i = 0; i < remainingWaitlisted.length; i++) {
      if (remainingWaitlisted[i].waitlistPosition !== i + 1) {
        await tx
          .update(gamePlayers)
          .set({ waitlistPosition: i + 1 })
          .where(eq(gamePlayers.id, remainingWaitlisted[i].id));
      }
    }

    return {
      found: true as const,
      wasConfirmed: entry.status === 'confirmed',
      prevConfirmedCount,
      promotedUserId,
      gameFormat: game?.format || '5v5',
    };
  });

  // Removing someone can orphan a captain, and promoting someone off the
  // waitlist leaves them with no side. Both only matter once teams exist,
  // which recomputeCaptains checks for itself.
  if (result.found) {
    await recomputeCaptains(database, gameId);
  }

  return result;
}
