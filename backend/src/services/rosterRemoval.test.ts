import { describe, it, expect } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { createTestDb, seedPlayer, seedGame, seedConfirmed, seedWaitlisted } from '../__tests__/helpers/testDb.js';
import { gamePlayers } from '../db/schema.js';
import { removePlayerFromGame } from './rosterRemoval.js';

async function rosterOf(db: any, gameId: number) {
  return db
    .select()
    .from(gamePlayers)
    .where(eq(gamePlayers.gameId, gameId))
    .orderBy(asc(gamePlayers.id));
}

describe('removePlayerFromGame', () => {
  it('deletes the roster row of a confirmed player', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 1, userId: 2 });

    const result = await removePlayerFromGame(db, 1, 2);

    expect(result.found).toBe(true);
    const roster = await rosterOf(db, 1);
    expect(roster.map((r: any) => r.userId)).toEqual([1]);
  });

  it('reports the removal as not found when the player is not on the roster', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });

    const result = await removePlayerFromGame(db, 1, 1);

    expect(result.found).toBe(false);
  });

  it('promotes the first waitlisted player when a confirmed player is removed', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedWaitlisted(db, { gameId: 1, userId: 2, position: 1 });
    await seedWaitlisted(db, { gameId: 1, userId: 3, position: 2 });

    const result = await removePlayerFromGame(db, 1, 1);

    expect(result).toMatchObject({ found: true, wasConfirmed: true, promotedUserId: 2 });
    const roster = await rosterOf(db, 1);
    const bea = roster.find((r: any) => r.userId === 2);
    expect(bea.status).toBe('confirmed');
    expect(bea.waitlistPosition).toBeNull();
  });

  it('renumbers the remaining waitlist after a promotion', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedPlayer(db, { id: 4, displayName: 'Dani' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedWaitlisted(db, { gameId: 1, userId: 2, position: 1 });
    await seedWaitlisted(db, { gameId: 1, userId: 3, position: 2 });
    await seedWaitlisted(db, { gameId: 1, userId: 4, position: 3 });

    await removePlayerFromGame(db, 1, 1);

    const roster = await rosterOf(db, 1);
    expect(roster.find((r: any) => r.userId === 3).waitlistPosition).toBe(1);
    expect(roster.find((r: any) => r.userId === 4).waitlistPosition).toBe(2);
  });

  it('closes the gap in waitlist positions when a waitlisted player is removed', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedWaitlisted(db, { gameId: 1, userId: 1, position: 1 });
    await seedWaitlisted(db, { gameId: 1, userId: 2, position: 2 });
    await seedWaitlisted(db, { gameId: 1, userId: 3, position: 3 });

    const result = await removePlayerFromGame(db, 1, 2);

    expect(result).toMatchObject({ found: true, wasConfirmed: false, promotedUserId: null });
    const roster = await rosterOf(db, 1);
    expect(roster.find((r: any) => r.userId === 1).waitlistPosition).toBe(1);
    expect(roster.find((r: any) => r.userId === 3).waitlistPosition).toBe(2);
  });

  it('reports the confirmed count before the removal so callers can detect threshold drops', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 1, userId: 2 });

    const result = await removePlayerFromGame(db, 1, 1);

    expect(result).toMatchObject({ found: true, prevConfirmedCount: 2, gameFormat: '5v5' });
  });
});
