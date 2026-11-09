import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';

/**
 * Unlike the proxy-mock suites in this directory, these tests run the admin
 * remove-player route against a real SQLite database, so the roster really is
 * mutated and the assertions mean something.
 */
vi.mock('../db/index.js', async () => {
  const { createClient } = await import('@libsql/client');
  const { drizzle } = await import('drizzle-orm/libsql');
  const { migrate } = await import('drizzle-orm/libsql/migrator');
  const { mkdtempSync } = await import('fs');
  const { tmpdir } = await import('os');
  const { join } = await import('path');
  const schema = await import('../db/schema.js');

  const dir = mkdtempSync(join(tmpdir(), 'pinkcard-route-'));
  const client = createClient({ url: `file:${join(dir, 'test.db')}` });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: './src/db/migrations' });
  return { db };
});

const sentEmails: { to: string; subject: string }[] = [];
vi.mock('../services/email.js', async () => {
  const actual = await vi.importActual<typeof import('../services/email.js')>('../services/email.js');
  return {
    ...actual,
    sendSingleEmail: async (opts: { to: string; subject: string }) => {
      sentEmails.push({ to: opts.to, subject: opts.subject });
      return true;
    },
    sendBatchNotification: async () => {},
  };
});

const { db } = await import('../db/index.js');
const { users, games, gamePlayers } = await import('../db/schema.js');
const { adminRouter } = await import('../routes/admin.js');
const { rosterRouter } = await import('../routes/roster.js');
const { teamsRouter } = await import('../routes/teams.js');

function mockAuth(user: Partial<Express.User>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.user = user as Express.User;
    (req as any).isAuthenticated = () => true;
    next();
  };
}

const adminUser: Partial<Express.User> = {
  id: 1, email: 'admin@test.com', displayName: 'Admin', role: 'admin',
  emailVerified: true, passwordHash: null, googleId: null, avatarUrl: null,
};

const playerUser: Partial<Express.User> = {
  id: 2, email: 'player@test.com', displayName: 'Player', role: 'player',
  emailVerified: true, passwordHash: null, googleId: null, avatarUrl: null,
};

function appFor(user: Partial<Express.User>) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(mockAuth(user));
  testApp.use('/api/admin', adminRouter);
  testApp.use('/api/games', rosterRouter);
  testApp.use('/api/games', teamsRouter);
  return testApp;
}

async function seedUser(id: number, displayName: string, emailNotifications = true) {
  await db.insert(users).values({
    id, email: `u${id}@test.local`, displayName, emailVerified: true, emailNotifications,
  });
}

async function seedGame(id: number, status: 'upcoming' | 'completed' = 'upcoming') {
  await db.insert(games).values({
    id, createdBy: 1, date: '2026-12-01T18:00:00.000Z', location: 'Pitch',
    format: '5v5', category: 'training', maxPlayers: 12, status,
  });
}

beforeEach(async () => {
  sentEmails.length = 0;
  await db.delete(gamePlayers);
  await db.delete(games);
  await db.delete(users);
});

describe('DELETE /api/admin/games/:id/players/:userId', () => {
  it('takes a confirmed player off the roster', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Added By Mistake');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });

    const res = await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(res.status).toBe(200);
    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    expect(rows).toHaveLength(0);
  });

  it('frees the slot for a waitlisted player', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Added By Mistake');
    await seedUser(6, 'Waiting');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 6, status: 'waitlisted', waitlistPosition: 1 });

    const res = await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(res.status).toBe(200);
    const [promoted] = await db
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, 1), eq(gamePlayers.userId, 6)));
    expect(promoted.status).toBe('confirmed');
  });

  it('emails the player who was removed', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Added By Mistake');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });

    await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(sentEmails.map(e => e.to)).toContain('u5@test.local');
  });

  it('does not email a player who opted out of notifications', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Added By Mistake', false);
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });

    await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(sentEmails.map(e => e.to)).not.toContain('u5@test.local');
  });

  it('rejects a non-admin with 403', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Added By Mistake');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });

    const res = await request(appFor(playerUser)).delete('/api/admin/games/1/players/5');

    expect(res.status).toBe(403);
    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    expect(rows).toHaveLength(1);
  });

  it('returns 404 when the player is not on the roster', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Not Playing');
    await seedGame(1);

    const res = await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(res.status).toBe(404);
  });

  it('refuses to edit the roster of a game that is not upcoming', async () => {
    await seedUser(1, 'Admin');
    await seedUser(5, 'Played');
    await seedGame(1, 'completed');
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed' });

    const res = await request(appFor(adminUser)).delete('/api/admin/games/1/players/5');

    expect(res.status).toBe(400);
    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    expect(rows).toHaveLength(1);
  });
});

describe('DELETE /api/games/:id/leave', () => {
  it('takes the caller off the roster', async () => {
    await seedUser(1, 'Admin');
    await seedUser(2, 'Player');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 2, status: 'confirmed' });

    const res = await request(appFor(playerUser)).delete('/api/games/1/leave');

    expect(res.status).toBe(200);
    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    expect(rows).toHaveLength(0);
  });

  it('promotes the first waitlisted player into the freed slot', async () => {
    await seedUser(1, 'Admin');
    await seedUser(2, 'Player');
    await seedUser(6, 'First Waiting');
    await seedUser(7, 'Second Waiting');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 2, status: 'confirmed' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 6, status: 'waitlisted', waitlistPosition: 1 });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 7, status: 'waitlisted', waitlistPosition: 2 });

    await request(appFor(playerUser)).delete('/api/games/1/leave');

    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    const first = rows.find(r => r.userId === 6)!;
    const second = rows.find(r => r.userId === 7)!;
    expect(first.status).toBe('confirmed');
    expect(first.waitlistPosition).toBeNull();
    expect(second.waitlistPosition).toBe(1);
  });

  it('leaves the roster alone when the caller is not on it', async () => {
    await seedUser(1, 'Admin');
    await seedUser(2, 'Player');
    await seedUser(6, 'Someone Else');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 6, status: 'confirmed' });

    await request(appFor(playerUser)).delete('/api/games/1/leave');

    const rows = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, 1));
    expect(rows.map(r => r.userId)).toEqual([6]);
  });
});

async function captainsOfGame(gameId: number) {
  const [row] = await db
    .select({ home: games.captainHomeId, away: games.captainAwayId })
    .from(games)
    .where(eq(games.id, gameId));
  return row;
}

describe('captains', () => {
  it('are assigned when teams are generated', async () => {
    await seedUser(1, 'Admin');
    for (let id = 2; id <= 5; id++) await seedUser(id, `P${id}`);
    await seedGame(1);
    for (let id = 2; id <= 5; id++) {
      await db.insert(gamePlayers).values({ gameId: 1, userId: id, status: 'confirmed' });
    }

    const res = await request(appFor(adminUser)).post('/api/games/1/teams').send({ mode: 'balanced' });

    expect(res.status).toBe(200);
    const captains = await captainsOfGame(1);
    expect(captains.home).not.toBeNull();
    expect(captains.away).not.toBeNull();
    expect(captains.home).not.toBe(captains.away);
  });

  it('never point at a player who is no longer in the game', async () => {
    await seedUser(1, 'Admin');
    // The strongest player on each side becomes its captain.
    await seedUser(2, 'Star A');
    await seedUser(3, 'Rest A');
    await seedUser(4, 'Star B');
    await seedUser(5, 'Rest B');
    await db.update(users).set({ technique: 5, stamina: 5, positioning: 5 }).where(eq(users.id, 2));
    await db.update(users).set({ technique: 5, stamina: 5, positioning: 5 }).where(eq(users.id, 4));
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 2, status: 'confirmed', team: 'A' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 3, status: 'confirmed', team: 'A' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 4, status: 'confirmed', team: 'B' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed', team: 'B' });
    await db.update(games).set({ captainHomeId: 2, captainAwayId: 4 }).where(eq(games.id, 1));

    await request(appFor(adminUser)).delete('/api/admin/games/1/players/2');

    const captains = await captainsOfGame(1);
    expect(captains.home).toBe(3);
    expect(captains.away).toBe(4);
  });

  it('follow the sides after a swap', async () => {
    await seedUser(1, 'Admin');
    await seedUser(2, 'Star A');
    await seedUser(3, 'Rest A');
    await seedUser(4, 'Star B');
    await seedUser(5, 'Rest B');
    await db.update(users).set({ technique: 5, stamina: 5, positioning: 5 }).where(eq(users.id, 2));
    await db.update(users).set({ technique: 1, stamina: 1, positioning: 1 }).where(eq(users.id, 3));
    await db.update(users).set({ technique: 4, stamina: 4, positioning: 4 }).where(eq(users.id, 4));
    // 5 must out-rate 3, otherwise the tie-break decides and the assertion
    // below would be asserting an arbitrary winner.
    await db.update(users).set({ technique: 2, stamina: 2, positioning: 2 }).where(eq(users.id, 5));
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 2, status: 'confirmed', team: 'A' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 3, status: 'confirmed', team: 'A' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 4, status: 'confirmed', team: 'B' });
    await db.insert(gamePlayers).values({ gameId: 1, userId: 5, status: 'confirmed', team: 'B' });
    await db.update(games).set({ captainHomeId: 2, captainAwayId: 4 }).where(eq(games.id, 1));

    // Move the captain of A over to B.
    await request(appFor(adminUser))
      .post('/api/games/1/teams/swap')
      .send({ playerIdA: 2, playerIdB: 5 });

    const captains = await captainsOfGame(1);
    expect(captains.home).toBe(5);
    expect(captains.away).toBe(2);
  });

  it('are left alone on a roster with no teams', async () => {
    await seedUser(1, 'Admin');
    await seedUser(2, 'Player');
    await seedGame(1);
    await db.insert(gamePlayers).values({ gameId: 1, userId: 2, status: 'confirmed' });

    await request(appFor(adminUser)).delete('/api/admin/games/1/players/2');

    expect(await captainsOfGame(1)).toEqual({ home: null, away: null });
  });
});
