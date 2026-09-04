import { sql, eq, and, desc, type SQL } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { users, games, gamePlayers, playerGoals } from '../db/schema.js';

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

export async function goalsRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  const conditions: SQL[] = [...seasonConditions(season)];
  if (userId !== undefined) {
    conditions.push(eq(playerGoals.userId, userId));
  }

  return database
    .select({
      userId: playerGoals.userId,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
    })
    .from(playerGoals)
    .innerJoin(users, eq(playerGoals.userId, users.id))
    .innerJoin(games, eq(playerGoals.gameId, games.id))
    .where(and(...conditions))
    .groupBy(playerGoals.userId)
    .orderBy(desc(sql`total_goals`));
}

export async function mvpRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  // The winner of each game is decided inside the subquery, so a userId filter
  // must be applied to the RESULT of that calculation -- filtering votes before
  // the HAVING clause would let a losing player look like a winner.
  const dateFilter = season
    ? sql`WHERE g.date >= ${season.startDate} ${
        season.endDate ? sql`AND g.date < ${season.endDate}` : sql``
      }`
    : sql``;

  const outerConditions: SQL[] = [];
  if (userId !== undefined) {
    outerConditions.push(sql`mvp_games.mvp_winner = ${userId}`);
  }

  return database
    .select({
      userId: sql<number>`mvp_winner`.as('userId'),
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      mvpCount: sql<number>`COUNT(*)`.as('mvp_count'),
    })
    .from(
      sql`(
        SELECT mv.votee_id as mvp_winner, mv.game_id
        FROM mvp_votes mv
        INNER JOIN games g ON g.id = mv.game_id
        ${dateFilter}
        GROUP BY mv.game_id, mv.votee_id
        HAVING COUNT(*) = (
          SELECT MAX(cnt) FROM (
            SELECT COUNT(*) as cnt FROM mvp_votes mv2
            WHERE mv2.game_id = mv.game_id
            GROUP BY mv2.votee_id
          )
        )
      ) as mvp_games`
    )
    .innerJoin(users, sql`${users.id} = mvp_games.mvp_winner`)
    .where(and(...outerConditions))
    .groupBy(sql`mvp_games.mvp_winner`)
    .orderBy(desc(sql`mvp_count`));
}

export interface PlayerTotals {
  gamesPlayed: number;
  goals: number;
  mvps: number;
}

export async function playerTotals(
  database: Database,
  userId: number,
  season: SeasonWindow
): Promise<PlayerTotals> {
  const [played] = await gamesPlayedRows(database, season, userId);
  const [scored] = await goalsRows(database, season, userId);
  const [mvp] = await mvpRows(database, season, userId);

  return {
    gamesPlayed: Number(played?.count ?? 0),
    goals: Number(scored?.totalGoals ?? 0),
    mvps: Number(mvp?.mvpCount ?? 0),
  };
}
