import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb, seedPlayer, seedGame, seedConfirmed, seedTeamPlayer } from '../__tests__/helpers/testDb.js';
import { games } from '../db/schema.js';
import { assignCaptains, repairCaptains } from './captains.js';

async function captainsOf(db: any, gameId: number) {
  const [row] = await db
    .select({ home: games.captainHomeId, away: games.captainAwayId })
    .from(games)
    .where(eq(games.id, gameId));
  return row;
}

async function fourPlayerGame(db: any) {
  for (let id = 1; id <= 4; id++) await seedPlayer(db, { id, displayName: `P${id}` });
  await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
  await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
  await seedTeamPlayer(db, { gameId: 1, userId: 2, team: 'A' });
  await seedTeamPlayer(db, { gameId: 1, userId: 3, team: 'B' });
  await seedTeamPlayer(db, { gameId: 1, userId: 4, team: 'B' });
}

describe('assignCaptains', () => {
  it('names a captain from each side', async () => {
    const { db } = await createTestDb();
    await fourPlayerGame(db);

    await assignCaptains(db, 1);

    const { home, away } = await captainsOf(db, 1);
    expect([1, 2]).toContain(home);
    expect([3, 4]).toContain(away);
  });

  it('leaves both unset when no teams have been generated', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });

    await assignCaptains(db, 1);

    expect(await captainsOf(db, 1)).toEqual({ home: null, away: null });
  });

  it('does not always hand the armband to the same player', async () => {
    const seen = new Set<number | null>();
    for (let i = 0; i < 40; i++) {
      const { db } = await createTestDb();
      await fourPlayerGame(db);
      await assignCaptains(db, 1);
      seen.add((await captainsOf(db, 1)).home);
    }
    expect(seen).toEqual(new Set([1, 2]));
  });
});

describe('repairCaptains', () => {
  it('leaves a captain who is still on their side alone', async () => {
    const { db } = await createTestDb();
    await fourPlayerGame(db);
    await db.update(games).set({ captainHomeId: 2, captainAwayId: 3 }).where(eq(games.id, 1));

    // Run it many times: a valid captain must never be reshuffled.
    for (let i = 0; i < 20; i++) await repairCaptains(db, 1);

    expect(await captainsOf(db, 1)).toEqual({ home: 2, away: 3 });
  });

  it('replaces a captain who has left the game', async () => {
    const { db } = await createTestDb();
    await fourPlayerGame(db);
    // A real user who is not on this game's roster -- they have left.
    await seedPlayer(db, { id: 9, displayName: 'Departed' });
    await db.update(games).set({ captainHomeId: 9, captainAwayId: 3 }).where(eq(games.id, 1));

    await repairCaptains(db, 1);

    const { home, away } = await captainsOf(db, 1);
    expect([1, 2]).toContain(home);
    expect(away).toBe(3);
  });

  it('replaces a captain who has moved to the other side', async () => {
    const { db } = await createTestDb();
    await fourPlayerGame(db);
    // 3 is on team B but recorded as the home captain.
    await db.update(games).set({ captainHomeId: 3, captainAwayId: 4 }).where(eq(games.id, 1));

    await repairCaptains(db, 1);

    const { home, away } = await captainsOf(db, 1);
    expect([1, 2]).toContain(home);
    expect(away).toBe(4);
  });

  it('clears the captain of a side that has emptied out', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Gone' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedTeamPlayer(db, { gameId: 1, userId: 1, team: 'A' });
    await db.update(games).set({ captainHomeId: 1, captainAwayId: 2 }).where(eq(games.id, 1));

    await repairCaptains(db, 1);

    const { home, away } = await captainsOf(db, 1);
    expect(home).toBe(1);
    expect(away).toBeNull();
  });

  it('leaves a captainless game with no teams alone', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'upcoming', date: '2026-12-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });

    await repairCaptains(db, 1);

    expect(await captainsOf(db, 1)).toEqual({ home: null, away: null });
  });
});
