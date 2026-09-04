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

import { goalsRows, mvpRows } from './playerStats.js';
import { seedGoals, seedMvpVote } from '../__tests__/helpers/testDb.js';

describe('goalsRows', () => {
  it('sums goals across games for each player', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-01-20' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 2, userId: 1, goals: 3 });

    const rows = await goalsRows(db, null);

    expect(Number(rows[0].totalGoals)).toBe(5);
  });

  it('restricts to one player when userId is given', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 1, userId: 2, goals: 7 });

    const rows = await goalsRows(db, null, 2);

    expect(rows).toHaveLength(1);
    expect(Number(rows[0].totalGoals)).toBe(7);
  });

  it('excludes goals from games outside the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 2, userId: 1, goals: 3 });

    const rows = await goalsRows(db, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(Number(rows[0].totalGoals)).toBe(2);
  });
});

describe('mvpRows', () => {
  it('counts only the vote winner of each game', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    // Ana gets 2 votes, Bea gets 1 -- only Ana counts.
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null);

    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(1);
    expect(Number(rows[0].mvpCount)).toBe(1);
  });

  it('counts both players when a game ties', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null);

    expect(rows).toHaveLength(2);
  });

  it('restricts to one player without breaking the winner calculation', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    // Bea loses this game 2-1; filtering by Bea must return no rows, not a win.
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null, 2);

    expect(rows).toHaveLength(0);
  });
});

import { playerTotals } from './playerStats.js';

describe('playerTotals', () => {
  it('returns zeros for a player with no matches', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });

    const totals = await playerTotals(db, 1, null);

    expect(totals).toEqual({ gamesPlayed: 0, goals: 0, mvps: 0 });
  });

  it('combines all three aggregations for one player', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 3 });
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });

    const totals = await playerTotals(db, 1, null);

    expect(totals).toEqual({ gamesPlayed: 1, goals: 3, mvps: 1 });
  });

  it('respects the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 3 });

    const totals = await playerTotals(db, 1, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(totals).toEqual({ gamesPlayed: 0, goals: 0, mvps: 0 });
  });
});
