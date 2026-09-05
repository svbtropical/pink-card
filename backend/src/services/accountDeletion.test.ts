import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { deleteAccount } from './accountDeletion.js';
import {
  createTestDb,
  seedPlayer,
  seedGame,
  seedConfirmed,
  seedGoals,
  type TestDatabase,
} from '../__tests__/helpers/testDb.js';
import { users, accountDeletions, verificationTokens } from '../db/schema.js';

async function seedWithRole(
  db: TestDatabase,
  opts: { id: number; displayName: string; role: 'player' | 'admin' | 'owner' }
) {
  await db.insert(users).values({
    id: opts.id,
    email: `user${opts.id}@test.local`,
    displayName: opts.displayName,
    emailVerified: true,
    role: opts.role,
  });
}

describe('deleteAccount', () => {
  describe('an account with no history', () => {
    it('removes the row outright', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Duplicate' });

      const result = await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'cuenta duplicada' });

      expect(result).toEqual({ ok: true, method: 'deleted' });
      const left = await db.select().from(users).where(eq(users.id, 5));
      expect(left).toHaveLength(0);
    });

    it('records an audit row naming who it was and why', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Duplicate' });

      await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'cuenta duplicada' });

      const [audit] = await db.select().from(accountDeletions);
      expect(audit.deletedUserId).toBe(5);
      expect(audit.displayName).toBe('Duplicate');
      expect(audit.email).toBe('player5@test.local');
      expect(audit.method).toBe('deleted');
      expect(audit.reason).toBe('cuenta duplicada');
      expect(audit.deletedBy).toBe(1);
    });
  });

  describe('an account whose only references are throwaway tokens', () => {
    it('still deletes outright -- a signup token is not history', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Duplicate' });
      await db.insert(verificationTokens).values({
        userId: 5,
        token: 'leftover-signup-token',
        type: 'email_verification',
        expiresAt: '2026-01-01',
      });

      const result = await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'cuenta duplicada' });

      expect(result).toEqual({ ok: true, method: 'deleted' });
      expect(await db.select().from(users).where(eq(users.id, 5))).toHaveLength(0);
      // the token goes with it
      expect(await db.select().from(verificationTokens)).toHaveLength(0);
    });

    it('does not touch tokens belonging to other users', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Duplicate' });
      await seedPlayer(db, { id: 6, displayName: 'Someone else' });
      await db.insert(verificationTokens).values({
        userId: 6, token: 'other-users-token', type: 'password_reset', expiresAt: '2026-01-01',
      });

      await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'x' });

      const left = await db.select().from(verificationTokens);
      expect(left).toHaveLength(1);
      expect(left[0].userId).toBe(6);
    });
  });

  describe('an account with match history', () => {
    it('anonymizes instead of deleting, so the history survives', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Veterano' });
      await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
      await seedConfirmed(db, { gameId: 1, userId: 5 });
      await seedGoals(db, { gameId: 1, userId: 5, goals: 3 });

      const result = await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'a peticion suya' });

      expect(result).toEqual({ ok: true, method: 'anonymized' });

      const [row] = await db.select().from(users).where(eq(users.id, 5));
      expect(row).toBeDefined();
      expect(row.displayName).toBe('Jugador eliminado');
      expect(row.email).toBe('deleted-5@removed.local');
      expect(row.passwordHash).toBeNull();
      expect(row.googleId).toBeNull();
      // Hidden from /api/players, which filters on emailVerified
      expect(row.emailVerified).toBe(false);
    });

    it('snapshots the real name and email in the audit row before wiping them', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedPlayer(db, { id: 5, displayName: 'Veterano' });
      await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
      await seedConfirmed(db, { gameId: 1, userId: 5 });

      await deleteAccount(db, { userId: 5, deletedBy: 1, reason: 'a peticion suya' });

      const [audit] = await db.select().from(accountDeletions);
      expect(audit.displayName).toBe('Veterano');
      expect(audit.email).toBe('player5@test.local');
      expect(audit.method).toBe('anonymized');
    });
  });

  describe('refusals', () => {
    it('refuses to delete a user who does not exist', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });

      const result = await deleteAccount(db, { userId: 99, deletedBy: 1, reason: 'x' });

      expect(result).toEqual({ ok: false, code: 'not_found' });
    });

    it('refuses to delete the caller themselves', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });

      const result = await deleteAccount(db, { userId: 1, deletedBy: 1, reason: 'x' });

      expect(result).toEqual({ ok: false, code: 'self' });
      const left = await db.select().from(users).where(eq(users.id, 1));
      expect(left).toHaveLength(1);
    });

    it('refuses to delete another owner', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });
      await seedWithRole(db, { id: 2, displayName: 'Other owner', role: 'owner' });

      const result = await deleteAccount(db, { userId: 2, deletedBy: 1, reason: 'x' });

      expect(result).toEqual({ ok: false, code: 'owner' });
      const left = await db.select().from(users).where(eq(users.id, 2));
      expect(left).toHaveLength(1);
    });

    it('writes no audit row when it refuses', async () => {
      const { db } = await createTestDb();
      await seedWithRole(db, { id: 1, displayName: 'Owner', role: 'owner' });

      await deleteAccount(db, { userId: 1, deletedBy: 1, reason: 'x' });

      expect(await db.select().from(accountDeletions)).toHaveLength(0);
    });
  });
});
