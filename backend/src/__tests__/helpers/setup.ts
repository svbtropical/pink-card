import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from '../../db/schema.js';
import { users, verificationTokens, inviteTokens, games, gamePlayers } from '../../db/schema.js';
import argon2 from 'argon2';

// Use in-memory SQLite for tests
const client = createClient({ url: ':memory:' });
export const testDb = drizzle(client, { schema });

// Create tables for test DB
export async function setupTestDb() {
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      google_id TEXT UNIQUE,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'player',
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      date TEXT NOT NULL,
      location TEXT NOT NULL,
      format TEXT NOT NULL,
      category TEXT NOT NULL,
      max_players INTEGER NOT NULL DEFAULT 12,
      status TEXT NOT NULL DEFAULT 'upcoming',
      score_home INTEGER,
      score_away INTEGER,
      result TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS game_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'confirmed',
      waitlist_position INTEGER,
      bringing_ball INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS game_players_game_user_unique ON game_players(game_id, user_id);

    CREATE TABLE IF NOT EXISTS invite_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      created_by INTEGER NOT NULL REFERENCES users(id),
      used_by INTEGER REFERENCES users(id),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS verification_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      token TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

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
  client.close();
}
