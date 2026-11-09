import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb, seedPlayer, seedGame, seedConfirmed, seedTeamPlayer } from '../__tests__/helpers/testDb.js';
import { games } from '../db/schema.js';
import { backfillCaptains } from './captains.js';

async function captainsOf(db: any, gameId: number) {
  const [row] = await db
    .select({ home: games.captainHomeId, away: games.captainAwayId })
    .from(games)
    .where(eq(games.id, gameId));
  return row;
}

describe('backfillCaptains', () => {
  it('names captains for a game whose teams predate the feature', async () => {
    const { db } = await createTestDb();
    for (let id = 1; id <= 4; id++) await seedPlayer(db, { id, displayName: `P${id}` });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 2, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });
    await seedTeamPlayer(db, { gameId: 1, userId: 4, team: 'B' });

    const count = await backfillCaptains(db);

    expect(count).toBe(1);
    const { home, away } = await captainsOf(db, 1);
    expect([1, 2]).toContain(home);
    expect([3, 4]).toContain(away);
  });

  it('leaves a game that has captains but no teams completely alone', async () => {
    // Historic games carry hand-set captains with no team assignments. Deriving
    // from empty sides would wipe them, and those names are still on display.
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 1, userId: 2 });
    await db.update(games).set({ captainHomeId: 1, captainAwayId: 2 }).where(eq(games.id, 1));

    const count = await backfillCaptains(db);

    expect(count).toBe(0);
    expect(await captainsOf(db, 1)).toEqual({ home: 1, away: 2 });
  });

  it('skips a game that already has both captains', async () => {
    const { db } = await createTestDb();
    for (let id = 1; id <= 4; id++) await seedPlayer(db, { id, displayName: `P${id}` });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });
    await db.update(games).set({ captainHomeId: 1, captainAwayId: 3 }).where(eq(games.id, 1));

    expect(await backfillCaptains(db)).toBe(0);
    expect(await captainsOf(db, 1)).toEqual({ home: 1, away: 3 });
  });

  it('fills only the missing half when one captain is already set', async () => {
    const { db } = await createTestDb();
    for (let id = 1; id <= 4; id++) await seedPlayer(db, { id, displayName: `P${id}` });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 2, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });
    await db.update(games).set({ captainHomeId: 2 }).where(eq(games.id, 1));

    await backfillCaptains(db);

    expect(await captainsOf(db, 1)).toEqual({ home: 2, away: 3 });
  });

  it('is safe to run twice', async () => {
    const { db } = await createTestDb();
    for (let id = 1; id <= 4; id++) await seedPlayer(db, { id, displayName: `P${id}` });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });

    await backfillCaptains(db);
    const first = await captainsOf(db, 1);
    const second = await backfillCaptains(db);

    expect(second).toBe(0);
    expect(await captainsOf(db, 1)).toEqual(first);
  });
});
