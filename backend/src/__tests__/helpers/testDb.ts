import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as schema from '../../db/schema.js';

export type TestDatabase = LibSQLDatabase<typeof schema>;

/**
 * A real, throwaway SQLite database with the production migrations applied.
 * Unlike the proxy mocks used elsewhere in this suite, queries here actually
 * execute, so aggregation logic is genuinely verified.
 *
 * Backed by a temp file rather than ':memory:' because libsql opens a fresh
 * connection for `db.transaction()`, and for an in-memory URL that connection
 * is a brand-new empty database -- any code under test that uses a transaction
 * would fail with "no such table".
 */
export async function createTestDb(): Promise<{ db: TestDatabase; client: Client }> {
  const dir = mkdtempSync(join(tmpdir(), 'pinkcard-test-'));
  const client = createClient({ url: `file:${join(dir, 'test.db')}` });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: './src/db/migrations' });
  return { db, client };
}

export async function seedPlayer(
  db: TestDatabase,
  opts: { id: number; displayName: string; technique?: number; stamina?: number; positioning?: number }
): Promise<void> {
  await db.insert(schema.users).values({
    id: opts.id,
    email: `player${opts.id}@test.local`,
    displayName: opts.displayName,
    emailVerified: true,
    ...(opts.technique !== undefined ? { technique: opts.technique } : {}),
    ...(opts.stamina !== undefined ? { stamina: opts.stamina } : {}),
    ...(opts.positioning !== undefined ? { positioning: opts.positioning } : {}),
  });
}

export async function seedGame(
  db: TestDatabase,
  opts: { id: number; status: 'upcoming' | 'completed' | 'cancelled'; date: string }
): Promise<void> {
  await db.insert(schema.games).values({
    id: opts.id,
    createdBy: 1,
    date: opts.date,
    location: 'Test Pitch',
    format: '5v5',
    category: 'training',
    maxPlayers: 12,
    status: opts.status,
  });
}

export async function seedConfirmed(
  db: TestDatabase,
  opts: { gameId: number; userId: number }
): Promise<void> {
  await db.insert(schema.gamePlayers).values({
    gameId: opts.gameId,
    userId: opts.userId,
    status: 'confirmed',
  });
}

export async function seedGoals(
  db: TestDatabase,
  opts: { gameId: number; userId: number; goals: number }
): Promise<void> {
  await db.insert(schema.playerGoals).values({
    gameId: opts.gameId,
    userId: opts.userId,
    goals: opts.goals,
  });
}

export async function seedMvpVote(
  db: TestDatabase,
  opts: { gameId: number; voterId: number; voteeId: number }
): Promise<void> {
  await db.insert(schema.mvpVotes).values({
    gameId: opts.gameId,
    voterId: opts.voterId,
    voteeId: opts.voteeId,
  });
}

export async function seedWaitlisted(
  db: TestDatabase,
  opts: { gameId: number; userId: number; position: number }
): Promise<void> {
  await db.insert(schema.gamePlayers).values({
    gameId: opts.gameId,
    userId: opts.userId,
    status: 'waitlisted',
    waitlistPosition: opts.position,
  });
}

export async function seedTeamPlayer(
  db: TestDatabase,
  opts: { gameId: number; userId: number; team: 'A' | 'B' }
): Promise<void> {
  await db.insert(schema.gamePlayers).values({
    gameId: opts.gameId,
    userId: opts.userId,
    status: 'confirmed',
    team: opts.team,
  });
}
