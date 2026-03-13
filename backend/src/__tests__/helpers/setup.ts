import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '../../db/schema.js';
import { users, verificationTokens, inviteTokens, games, gamePlayers } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import argon2 from 'argon2';

// Use DATABASE_URL with _test suffix, or fall back to DATABASE_URL
const testDbUrl = process.env.DATABASE_URL_TEST || process.env.DATABASE_URL || 'postgresql://localhost:5432/partio_test';

const queryClient = postgres(testDbUrl);
export const testDb = drizzle(queryClient, { schema });

export interface CreateTestUserOptions {
  email?: string;
  displayName?: string;
  password?: string;
  role?: 'player' | 'admin';
  emailVerified?: boolean;
  googleId?: string | null;
  avatarUrl?: string | null;
}

export async function createTestUser(opts: CreateTestUserOptions = {}) {
  const email = opts.email ?? `test-${Date.now()}@example.com`;
  const displayName = opts.displayName ?? 'Test User';
  const passwordHash = opts.password ? await argon2.hash(opts.password) : null;
  const role = opts.role ?? 'player';
  const emailVerified = opts.emailVerified ?? false;

  const [user] = await testDb.insert(users).values({
    email,
    displayName,
    passwordHash,
    role,
    emailVerified,
    googleId: opts.googleId ?? null,
    avatarUrl: opts.avatarUrl ?? null,
  }).returning();

  return user;
}

export async function cleanupTestData() {
  // Delete in order respecting foreign keys
  await testDb.delete(gamePlayers);
  await testDb.delete(games);
  await testDb.delete(verificationTokens);
  await testDb.delete(inviteTokens);
  await testDb.delete(users);
}

export async function closeTestDb() {
  await queryClient.end();
}
