import { eq, and, inArray } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { users, games, gamePlayers, verificationTokens, accountDeletions } from '../db/schema.js';

export type Database = LibSQLDatabase<typeof schema>;

export type DeleteAccountResult =
  | { ok: true; method: 'deleted' | 'anonymized' }
  | { ok: false; code: 'not_found' | 'self' | 'owner' };

export interface DeleteAccountInput {
  userId: number;
  deletedBy: number;
  reason: string;
}

/**
 * SQLite refuses a DELETE that would orphan a referencing row.
 *
 * libsql wraps the driver error, and drizzle wraps that again, so the useful
 * signal sits somewhere down the `cause` chain rather than on the thrown error.
 * Matching on the SQLite error CODE rather than the message keeps this stable
 * across driver versions and locales.
 */
function isForeignKeyViolation(err: unknown): boolean {
  let current: any = err;
  for (let depth = 0; current && depth < 5; depth++) {
    if (current.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' || current.rawCode === 787) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

/**
 * Remove an account on an owner's behalf.
 *
 * Every foreign key pointing at `users.id` is RESTRICT, so an account that has
 * played is undeletable by design -- deleting it would orphan match history.
 * Rather than enumerate the referencing tables (a list that silently rots as
 * tables are added), this attempts the delete and treats the database's own
 * refusal as the signal to fall back to anonymizing: the same wipe that
 * self-deletion performs, which leaves history intact while removing the person.
 *
 * Anonymized accounts set `emailVerified = false`, which is what keeps them out
 * of `GET /api/players`.
 */
export async function deleteAccount(
  database: Database,
  { userId, deletedBy, reason }: DeleteAccountInput
): Promise<DeleteAccountResult> {
  if (userId === deletedBy) {
    return { ok: false, code: 'self' };
  }

  const [target] = await database.select().from(users).where(eq(users.id, userId));
  if (!target) {
    return { ok: false, code: 'not_found' };
  }
  if (target.role === 'owner') {
    return { ok: false, code: 'owner' };
  }

  // Captured before either branch destroys them -- the audit row is the only
  // surviving record of who this account belonged to.
  const snapshot = { displayName: target.displayName, email: target.email };

  // Throwaway rows first. A leftover signup or password-reset token is enough
  // for RESTRICT to fire, which would otherwise strand an untouched duplicate
  // account as a permanent "Jugador eliminado" over nothing. These are
  // short-lived credentials for an account that is going away either way, so
  // they are cleared on both paths.
  await database.delete(verificationTokens).where(eq(verificationTokens.userId, userId));

  let method: 'deleted' | 'anonymized';
  try {
    await database.delete(users).where(eq(users.id, userId));
    method = 'deleted';
  } catch (err) {
    if (!isForeignKeyViolation(err)) throw err;

    // Drop them from upcoming games only; past participation is the history we
    // are preserving by not deleting the row. Mirrors self-deletion in auth.ts.
    const upcoming = await database
      .select({ id: games.id })
      .from(games)
      .where(eq(games.status, 'upcoming'));

    if (upcoming.length > 0) {
      await database.delete(gamePlayers).where(
        and(
          eq(gamePlayers.userId, userId),
          inArray(gamePlayers.gameId, upcoming.map((g) => g.id))
        )
      );
    }

    await database
      .update(users)
      .set({
        displayName: 'Jugador eliminado',
        email: `deleted-${userId}@removed.local`,
        passwordHash: null,
        googleId: null,
        avatarUrl: null,
        emailVerified: false,
        emailNotifications: false,
      })
      .where(eq(users.id, userId));

    method = 'anonymized';
  }

  await database.insert(accountDeletions).values({
    deletedUserId: userId,
    displayName: snapshot.displayName,
    email: snapshot.email,
    method,
    reason: reason.trim(),
    deletedBy,
  });

  return { ok: true, method };
}
