import { sqliteTable, integer, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// Users table
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  googleId: text('google_id').unique(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  role: text('role', { enum: ['player', 'admin'] }).notNull().default('player'),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  emailNotifications: integer('email_notifications', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Games table
export const games = sqliteTable('games', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdBy: integer('created_by').notNull().references(() => users.id),
  date: text('date').notNull(), // ISO 8601 datetime string
  location: text('location').notNull(),
  format: text('format', { enum: ['5v5', '7v7', '11v11'] }).notNull(),
  category: text('category', { enum: ['training', 'match'] }).notNull(),
  maxPlayers: integer('max_players').notNull().default(12),
  status: text('status', { enum: ['upcoming', 'completed', 'cancelled'] }).notNull().default('upcoming'),
  scoreHome: integer('score_home'),
  scoreAway: integer('score_away'),
  result: text('result'),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
});

// Game Players (roster) table
export const gamePlayers = sqliteTable('game_players', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  status: text('status', { enum: ['confirmed', 'waitlisted'] }).notNull().default('confirmed'),
  waitlistPosition: integer('waitlist_position'),
  bringingBall: integer('bringing_ball', { mode: 'boolean' }).notNull().default(false),
  joinedAt: text('joined_at').notNull().default(sql`(datetime('now'))`),
}, (table) => [
  uniqueIndex('game_players_game_user_unique').on(table.gameId, table.userId),
]);

// Invite Tokens table
export const inviteTokens = sqliteTable('invite_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  token: text('token').notNull().unique(),
  createdBy: integer('created_by').notNull().references(() => users.id),
  usedBy: integer('used_by').references(() => users.id),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Verification Tokens table (email verification + password reset)
export const verificationTokens = sqliteTable('verification_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  token: text('token').notNull().unique(),
  type: text('type', { enum: ['email_verification', 'password_reset'] }).notNull(),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});
