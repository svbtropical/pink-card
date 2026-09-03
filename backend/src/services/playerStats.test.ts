import { describe, it, expect } from 'vitest';
import { createTestDb, seedPlayer } from '../__tests__/helpers/testDb.js';
import { users } from '../db/schema.js';

describe('test harness', () => {
  it('applies migrations and round-trips a row', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0].displayName).toBe('Ana');
    expect(rows[0].role).toBe('player');
  });
});

import { gamesPlayedRows } from './playerStats.js';
import { seedGame, seedConfirmed } from '../__tests__/helpers/testDb.js';

describe('gamesPlayedRows', () => {
  it('counts only confirmed players in completed games', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-01-20' });
    await seedGame(db, { id: 3, status: 'upcoming', date: '2026-02-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });
    await seedConfirmed(db, { gameId: 3, userId: 1 });

    const rows = await gamesPlayedRows(db, null);

    expect(rows).toHaveLength(1);
    expect(Number(rows[0].count)).toBe(2);
  });

  it('restricts to one player when userId is given', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 1, userId: 2 });

    const rows = await gamesPlayedRows(db, null, 2);

    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(2);
    expect(rows[0].displayName).toBe('Bea');
  });

  it('excludes games outside the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });

    const rows = await gamesPlayedRows(db, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(Number(rows[0].count)).toBe(1);
  });

  it('includes everything after startDate when the season is open-ended', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2025-12-01' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });

    const rows = await gamesPlayedRows(db, { startDate: '2026-01-01', endDate: null });

    expect(Number(rows[0].count)).toBe(1);
  });
});
