import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb, seedPlayer, seedGame, seedConfirmed, seedTeamPlayer } from '../__tests__/helpers/testDb.js';
import { games } from '../db/schema.js';
import { recomputeCaptains } from './captains.js';

async function captainsOf(db: any, gameId: number) {
  const [row] = await db
    .select({ home: games.captainHomeId, away: games.captainAwayId })
    .from(games)
    .where(eq(games.id, gameId));
  return row;
}

describe('recomputeCaptains', () => {
  it('names the best player on each side', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana', technique: 3, stamina: 3, positioning: 3 });
    await seedPlayer(db, { id: 2, displayName: 'Bea', technique: 5, stamina: 5, positioning: 5 });
    await seedPlayer(db, { id: 3, displayName: 'Cris', technique: 4, stamina: 4, positioning: 4 });
    await seedPlayer(db, { id: 4, displayName: 'Dani', technique: 2, stamina: 2, positioning: 2 });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 2, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });
    await seedTeamPlayer(db, { gameId: 1, userId: 4, team: 'B' });

    await recomputeCaptains(db, 1);

    expect(await captainsOf(db, 1)).toEqual({ home: 2, away: 3 });
  });

  it('leaves both captains unset when no teams have been generated', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });

    await recomputeCaptains(db, 1);

    expect(await captainsOf(db, 1)).toEqual({ home: null, away: null });
  });

  it('hands the armband to the next best when the captain is gone', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana', technique: 4, stamina: 4, positioning: 4 });
    await seedPlayer(db, { id: 3, displayName: 'Cris', technique: 3, stamina: 3, positioning: 3 });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    // The 5-rated captain of A has already left the roster.
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });

    await recomputeCaptains(db, 1);

    expect((await captainsOf(db, 1)).home).toBe(1);
  });

  it('clears the captain of a side that has emptied out', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });

    await recomputeCaptains(db, 1);

    const row = await captainsOf(db, 1);
    expect(row.home).toBe(1);
    expect(row.away).toBeNull();
  });
});
