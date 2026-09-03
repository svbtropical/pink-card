import { sql, eq, and, desc, type SQL } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { users, games, gamePlayers } from '../db/schema.js';

export type Database = LibSQLDatabase<typeof schema>;

/** A season's date range. `null` means all time. An open-ended season has endDate null. */
export type SeasonWindow = { startDate: string; endDate: string | null } | null;

/**
 * Date conditions for a season window, returned as an array so callers can
 * spread them into their own condition list. This is what removes the
 * duplicated season/no-season query branches that rankings.ts used to carry.
 */
function seasonConditions(season: SeasonWindow): SQL[] {
  if (!season) return [];
  const conditions: SQL[] = [sql`${games.date} >= ${season.startDate}`];
  if (season.endDate) {
    conditions.push(sql`${games.date} < ${season.endDate}`);
  }
  return conditions;
}

export async function gamesPlayedRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  const conditions: SQL[] = [
    eq(gamePlayers.status, 'confirmed'),
    eq(games.status, 'completed'),
    ...seasonConditions(season),
  ];
  if (userId !== undefined) {
    conditions.push(eq(gamePlayers.userId, userId));
  }

  return database
    .select({
      userId: gamePlayers.userId,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      count: sql<number>`COUNT(*)`.as('count'),
    })
    .from(gamePlayers)
    .innerJoin(users, eq(gamePlayers.userId, users.id))
    .innerJoin(games, eq(gamePlayers.gameId, games.id))
    .where(and(...conditions))
    .groupBy(gamePlayers.userId)
    .orderBy(desc(sql`count`));
}
