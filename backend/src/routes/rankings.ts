import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { games, gamePlayers, users, playerGoals, mvpVotes, seasons } from '../db/schema.js';
import { eq, and, desc, sql, isNull } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

// --- Schemas ---

const createSeasonSchema = z.object({
  name: z.string().min(1).max(100),
  startDate: z.string().datetime(),
});

// --- Router ---

export const rankingsRouter = Router();

// GET /api/rankings -- Leaderboard data
rankingsRouter.get('/rankings', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const seasonParam = (req.query.season as string) || 'all';
    let seasonFilter: { startDate: string; endDate: string | null } | null = null;

    // Look up season if a specific ID is provided
    if (seasonParam !== 'all') {
      const seasonId = parseInt(seasonParam, 10);
      if (isNaN(seasonId)) {
        return res.status(400).json({ message: 'Invalid season ID' });
      }
      const [season] = await db
        .select()
        .from(seasons)
        .where(eq(seasons.id, seasonId));
      if (!season) {
        return res.status(404).json({ message: 'Season not found' });
      }
      seasonFilter = { startDate: season.startDate, endDate: season.endDate };
    }

    // 1. Games Played: COUNT of gamePlayers entries for completed games
    const gamesPlayedQuery = seasonFilter
      ? db
          .select({
            userId: gamePlayers.userId,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            count: sql<number>`COUNT(*)`.as('count'),
          })
          .from(gamePlayers)
          .innerJoin(users, eq(gamePlayers.userId, users.id))
          .innerJoin(games, eq(gamePlayers.gameId, games.id))
          .where(
            and(
              eq(gamePlayers.status, 'confirmed'),
              eq(games.status, 'completed'),
              sql`${games.date} >= ${seasonFilter.startDate}`,
              seasonFilter.endDate ? sql`${games.date} < ${seasonFilter.endDate}` : sql`1=1`
            )
          )
          .groupBy(gamePlayers.userId)
          .orderBy(desc(sql`count`))
      : db
          .select({
            userId: gamePlayers.userId,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            count: sql<number>`COUNT(*)`.as('count'),
          })
          .from(gamePlayers)
          .innerJoin(users, eq(gamePlayers.userId, users.id))
          .innerJoin(games, eq(gamePlayers.gameId, games.id))
          .where(
            and(
              eq(gamePlayers.status, 'confirmed'),
              eq(games.status, 'completed')
            )
          )
          .groupBy(gamePlayers.userId)
          .orderBy(desc(sql`count`));

    const gamesPlayed = await gamesPlayedQuery;

    // 2. Top Scorers: SUM of goals
    const topScorersQuery = seasonFilter
      ? db
          .select({
            userId: playerGoals.userId,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
          })
          .from(playerGoals)
          .innerJoin(users, eq(playerGoals.userId, users.id))
          .innerJoin(games, eq(playerGoals.gameId, games.id))
          .where(
            and(
              sql`${games.date} >= ${seasonFilter.startDate}`,
              seasonFilter.endDate ? sql`${games.date} < ${seasonFilter.endDate}` : sql`1=1`
            )
          )
          .groupBy(playerGoals.userId)
          .orderBy(desc(sql`total_goals`))
      : db
          .select({
            userId: playerGoals.userId,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
          })
          .from(playerGoals)
          .innerJoin(users, eq(playerGoals.userId, users.id))
          .groupBy(playerGoals.userId)
          .orderBy(desc(sql`total_goals`));

    const topScorers = await topScorersQuery;

    // 3. Most MVPs: Count of games where user received the most votes
    // Uses raw SQL subquery for the complex per-game MVP winner logic
    const mostMvpsQuery = seasonFilter
      ? db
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
              WHERE g.date >= ${seasonFilter.startDate}
              ${seasonFilter.endDate ? sql`AND g.date < ${seasonFilter.endDate}` : sql``}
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
          .groupBy(sql`mvp_games.mvp_winner`)
          .orderBy(desc(sql`mvp_count`))
      : db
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
          .groupBy(sql`mvp_games.mvp_winner`)
          .orderBy(desc(sql`mvp_count`));

    const mostMvps = await mostMvpsQuery;

    res.json({ gamesPlayed, topScorers, mostMvps });
  } catch (error) {
    console.error('Error getting rankings:', error);
    res.status(500).json({ message: 'Failed to get rankings' });
  }
});

// GET /api/seasons -- List all seasons
rankingsRouter.get('/seasons', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const allSeasons = await db
      .select()
      .from(seasons)
      .orderBy(desc(seasons.startDate));

    res.json(allSeasons);
  } catch (error) {
    console.error('Error listing seasons:', error);
    res.status(500).json({ message: 'Failed to list seasons' });
  }
});

// POST /api/seasons -- Create a new season (admin only)
rankingsRouter.post('/seasons', isAdmin, isVerified, validate(createSeasonSchema), async (req: Request, res: Response) => {
  try {
    const { name, startDate } = req.body;

    // Auto-close previous active season (endDate IS NULL)
    const [activeSeason] = await db
      .select()
      .from(seasons)
      .where(isNull(seasons.endDate));

    if (activeSeason) {
      await db
        .update(seasons)
        .set({ endDate: startDate })
        .where(eq(seasons.id, activeSeason.id));
    }

    // Insert new season
    const [created] = await db
      .insert(seasons)
      .values({
        name,
        startDate,
        createdBy: req.user!.id,
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating season:', error);
    res.status(500).json({ message: 'Failed to create season' });
  }
});
