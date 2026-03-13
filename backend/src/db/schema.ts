import { pgTable, integer, text, varchar, boolean, timestamp, pgEnum, unique } from 'drizzle-orm/pg-core';

// Enums
export const roleEnum = pgEnum('role', ['player', 'admin']);
export const formatEnum = pgEnum('format', ['5v5', '7v7', '11v11']);
export const categoryEnum = pgEnum('category', ['training', 'match']);
export const rosterStatusEnum = pgEnum('roster_status', ['confirmed', 'waitlisted']);
export const gameStatusEnum = pgEnum('game_status', ['upcoming', 'completed', 'cancelled']);
export const tokenTypeEnum = pgEnum('token_type', ['email_verification', 'password_reset']);

// Users table
export const users = pgTable('users', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  email: varchar({ length: 320 }).notNull().unique(),
  passwordHash: text('password_hash'),
  googleId: varchar('google_id', { length: 255 }).unique(),
  displayName: varchar('display_name', { length: 100 }).notNull(),
  avatarUrl: text('avatar_url'),
  role: roleEnum().notNull().default('player'),
  emailVerified: boolean('email_verified').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Games table
export const games = pgTable('games', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  createdBy: integer('created_by').notNull().references(() => users.id),
  date: timestamp('date').notNull(),
  location: varchar({ length: 255 }).notNull(),
  format: formatEnum().notNull(),
  category: categoryEnum().notNull(),
  maxPlayers: integer('max_players').notNull().default(12),
  status: gameStatusEnum().notNull().default('upcoming'),
  scoreHome: integer('score_home'),
  scoreAway: integer('score_away'),
  result: varchar({ length: 5 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdateFn(() => new Date()),
});

// Game Players (roster) table
export const gamePlayers = pgTable('game_players', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  status: rosterStatusEnum().notNull().default('confirmed'),
  waitlistPosition: integer('waitlist_position'),
  bringingBall: boolean('bringing_ball').notNull().default(false),
  joinedAt: timestamp('joined_at').notNull().defaultNow(),
}, (table) => [
  unique('game_players_game_user_unique').on(table.gameId, table.userId),
]);

// Invite Tokens table
export const inviteTokens = pgTable('invite_tokens', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  token: varchar({ length: 64 }).notNull().unique(),
  createdBy: integer('created_by').notNull().references(() => users.id),
  usedBy: integer('used_by').references(() => users.id),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Verification Tokens table (email verification + password reset)
export const verificationTokens = pgTable('verification_tokens', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  userId: integer('user_id').notNull().references(() => users.id),
  token: varchar({ length: 64 }).notNull().unique(),
  type: tokenTypeEnum().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
