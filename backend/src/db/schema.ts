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
  role: text('role', { enum: ['player', 'admin', 'owner'] }).notNull().default('player'),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  emailNotifications: integer('email_notifications', { mode: 'boolean' }).notNull().default(true),
  technique: integer('technique').notNull().default(3),
  stamina: integer('stamina').notNull().default(3),
  positioning: integer('positioning').notNull().default(3),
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
  captainHomeId: integer('captain_home_id').references(() => users.id),
  captainAwayId: integer('captain_away_id').references(() => users.id),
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
  team: text('team'), // 'A' | 'B' | null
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

// Player Goals -- one row per player per game
export const playerGoals = sqliteTable('player_goals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  goals: integer('goals').notNull().default(0),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => [
  uniqueIndex('player_goals_game_user_unique').on(table.gameId, table.userId),
]);

// MVP Votes -- one vote per voter per game, immutable
export const mvpVotes = sqliteTable('mvp_votes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  voterId: integer('voter_id').notNull().references(() => users.id),
  voteeId: integer('votee_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => [
  uniqueIndex('mvp_votes_game_voter_unique').on(table.gameId, table.voterId),
]);

// Seasons -- admin-created periods for ranking segmentation
export const seasons = sqliteTable('seasons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  createdBy: integer('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Score Change History -- audit trail for dispute transparency
export const scoreChangeHistory = sqliteTable('score_change_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  changedBy: integer('changed_by').notNull().references(() => users.id),
  fieldChanged: text('field_changed').notNull(),
  oldValue: text('old_value'),
  newValue: text('new_value').notNull(),
  targetUserId: integer('target_user_id').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Recurring Schedules table (single row for weekly auto-game creation)
export const recurringSchedules = sqliteTable('recurring_schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dayOfWeek: integer('day_of_week').notNull(), // 0=Sunday, 6=Saturday
  time: text('time').notNull(), // "HH:mm" format
  location: text('location').notNull(),
  format: text('format', { enum: ['5v5', '7v7', '11v11'] }).notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdBy: integer('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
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

// Sanctions -- permanent disciplinary log, one row per sanction
export const sanctions = sqliteTable('sanctions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  level: text('level', { enum: ['small', 'medium', 'severe'] }).notNull(),
  points: integer('points').notNull(), // stored at issue time (1/2/4)
  reason: text('reason').notNull(),
  isExpulsion: integer('is_expulsion', { mode: 'boolean' }).notNull().default(false),
  issuedBy: integer('issued_by').notNull().references(() => users.id),
  banId: integer('ban_id').references(() => bans.id), // set when consumed by a ban
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Bans -- one row per ban. Three types:
//   games     -> barred for `gamesRequired` completed games since startAt (accumulation)
//   time      -> barred until endAt (severe = 30 days)
//   permanent -> expulsion (admin), never auto-lifts
export const bans = sqliteTable('bans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  type: text('type', { enum: ['games', 'time', 'permanent'] }).notNull(),
  reason: text('reason').notNull(),
  startAt: text('start_at').notNull().default(sql`(datetime('now'))`),
  gamesRequired: integer('games_required'), // games bans only (=2); null otherwise
  endAt: text('end_at'), // time bans only (start+30d); null for games/permanent
  liftedAt: text('lifted_at'),
  liftedBy: integer('lifted_by').references(() => users.id),
  createdBy: integer('created_by').references(() => users.id), // null = system accumulation ban
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Account Deletions -- audit trail for owner-initiated account removal.
//
// `deletedUserId` deliberately carries NO foreign key: when the account had no
// history the users row is genuinely gone, and a FK would either block the
// delete or erase the audit record along with it. The name and email snapshots
// exist for the same reason -- they are the only surviving record of who the
// account belonged to.
//
// `method` records what actually happened:
//   deleted    -> the users row was removed outright (no history to preserve)
//   anonymized -> the row was kept but stripped, because match history
//                 (games, goals, MVP votes) referenced it
export const accountDeletions = sqliteTable('account_deletions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  deletedUserId: integer('deleted_user_id').notNull(),
  displayName: text('display_name').notNull(),
  email: text('email').notNull(),
  method: text('method', { enum: ['deleted', 'anonymized'] }).notNull(),
  reason: text('reason').notNull(),
  deletedBy: integer('deleted_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});
