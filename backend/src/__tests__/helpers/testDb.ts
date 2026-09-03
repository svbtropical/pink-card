import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from '../../db/schema.js';

export type TestDatabase = LibSQLDatabase<typeof schema>;

/**
 * A real SQLite database in memory with the production migrations applied.
 * Unlike the proxy mocks used elsewhere in this suite, queries here actually
 * execute, so aggregation logic is genuinely verified.
 */
export async function createTestDb(): Promise<{ db: TestDatabase; client: Client }> {
  const client = createClient({ url: ':memory:' });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: './src/db/migrations' });
  return { db, client };
}

export async function seedPlayer(
  db: TestDatabase,
  opts: { id: number; displayName: string }
): Promise<void> {
  await db.insert(schema.users).values({
    id: opts.id,
    email: `player${opts.id}@test.local`,
    displayName: opts.displayName,
    emailVerified: true,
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
