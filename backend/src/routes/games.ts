import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { games, gamePlayers, users, mvpVotes, playerGoals } from '../db/schema.js';
import { eq, and, count, sql, gt, lt, or, inArray, asc, desc } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { notifyNewGame } from '../services/notifications.js';

// --- Schemas ---

const createGameSchema = z.object({
  date: z.string().datetime(),
  location: z.string().min(1).max(255),
  format: z.enum(['5v5', '7v7', '11v11']),
  category: z.enum(['training', 'match']),
  maxPlayers: z.number().int().min(2).max(30).default(12),
});

const updateGameSchema = z.object({
  date: z.string().datetime().optional(),
  location: z.string().min(1).max(255).optional(),
  format: z.enum(['5v5', '7v7', '11v11']).optional(),
  category: z.enum(['training', 'match']).optional(),
  maxPlayers: z.number().int().min(2).max(30).optional(),
});

// --- Utility ---

export function getMinPlayers(format: string): number {
  switch (format) {
    case '5v5': return 10;
    case '7v7': return 14;
    case '11v11': return 22;
    default: return 10;
  }
}

// --- Router ---

export const gamesRouter = Router();

// POST /api/games - Create a game (admin only)
gamesRouter.post('/', isAdmin, isVerified, validate(createGameSchema), async (req: Request, res: Response) => {
  try {
    const { date, location, format, category, maxPlayers } = req.body;

    const [game] = await db.insert(games).values({
      createdBy: req.user!.id,
      date: new Date(date).toISOString(),
      location,
      format,
      category,
      maxPlayers,
      status: 'upcoming',
    }).returning();

    res.status(201).json(game);

    // Fire-and-forget: notify all opted-in users about new game
    notifyNewGame(game, req.user!.id).catch(err =>
      console.error('[NOTF] Failed to send new game notification:', err)
    );
  } catch (error) {
    console.error('Error creating game:', error);
    res.status(500).json({ message: 'Failed to create game' });
  }
});

// GET /api/games - List games (authenticated, verified)
gamesRouter.get('/', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string;
    const now = new Date().toISOString();

    let gamesList;

    if (status === 'past') {
      // Past: completed, cancelled, or date has passed
      gamesList = await db
        .select()
        .from(games)
        .where(
          or(
            inArray(games.status, ['completed', 'cancelled']),
            lt(games.date, now)
          )
        )
        .orderBy(desc(games.date));
    } else {
      // Default: upcoming
      gamesList = await db
        .select()
        .from(games)
        .where(
          and(
            eq(games.status, 'upcoming'),
            gt(games.date, now)
          )
        )
        .orderBy(asc(games.date));
    }

    // Enrich each game with confirmed count and min threshold
    const isPastQuery = status === 'past';
    const currentUserId = req.user!.id;

    const enriched = await Promise.all(
      gamesList.map(async (game) => {
        const [{ confirmedCount }] = await db
          .select({ confirmedCount: count() })
          .from(gamePlayers)
          .where(
            and(
              eq(gamePlayers.gameId, game.id),
              eq(gamePlayers.status, 'confirmed')
            )
          );

        const [{ ballCount }] = await db
          .select({ ballCount: count() })
          .from(gamePlayers)
          .where(
            and(
              eq(gamePlayers.gameId, game.id),
              eq(gamePlayers.status, 'confirmed'),
              eq(gamePlayers.bringingBall, true)
            )
          );

        const minPlayers = getMinPlayers(game.format);

        const base = {
          ...game,
          confirmedCount: Number(confirmedCount),
          ballCount: Number(ballCount),
          minPlayers,
          thresholdMet: Number(confirmedCount) >= minPlayers,
        };

        // For past games, add mvpWinnerName and currentUserHasStats
        if (isPastQuery) {
          // MVP winner: find votee with most votes for this game
          const mvpResult = await db
            .select({
              voteeId: mvpVotes.voteeId,
              displayName: users.displayName,
              voteCount: sql<number>`COUNT(*)`.as('vote_count'),
            })
            .from(mvpVotes)
            .innerJoin(users, eq(mvpVotes.voteeId, users.id))
            .where(eq(mvpVotes.gameId, game.id))
            .groupBy(mvpVotes.voteeId)
            .orderBy(desc(sql`vote_count`))
            .limit(1);

          const mvpWinnerName = mvpResult.length > 0 ? mvpResult[0].displayName : null;

          // Check if current user has logged stats (goals) for this game
          const [goalsEntry] = await db
            .select({ id: playerGoals.id })
            .from(playerGoals)
            .where(
              and(
                eq(playerGoals.gameId, game.id),
                eq(playerGoals.userId, currentUserId)
              )
            );

          // Resolve captain names for training games
          let captainHomeName: string | null = null;
          let captainAwayName: string | null = null;
          if (game.captainHomeId) {
            const [ch] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, game.captainHomeId));
            captainHomeName = ch?.displayName ?? null;
          }
          if (game.captainAwayId) {
            const [ca] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, game.captainAwayId));
            captainAwayName = ca?.displayName ?? null;
          }

          return {
            ...base,
            mvpWinnerName,
            currentUserHasStats: !!goalsEntry,
            captainHomeName,
            captainAwayName,
          };
        }

        return base;
      })
    );

    res.json(enriched);
  } catch (error) {
    console.error('Error listing games:', error);
    res.status(500).json({ message: 'Failed to list games' });
  }
});

// GET /api/games/:id - Get game detail (authenticated, verified)
gamesRouter.get('/:id', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Fetch game
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId));

    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    // Get confirmed count
    const [{ confirmedCount }] = await db
      .select({ confirmedCount: count() })
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'confirmed')
        )
      );

    // Get waitlist count
    const [{ waitlistCount }] = await db
      .select({ waitlistCount: count() })
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'waitlisted')
        )
      );

    // Get confirmed players with user info
    const confirmedPlayers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        bringingBall: gamePlayers.bringingBall,
        joinedAt: gamePlayers.joinedAt,
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'confirmed')
        )
      )
      .orderBy(asc(gamePlayers.joinedAt));

    // Get waitlisted players with user info
    const waitlistedPlayers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        waitlistPosition: gamePlayers.waitlistPosition,
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'waitlisted')
        )
      )
      .orderBy(asc(gamePlayers.waitlistPosition));

    // Get current user's status for this game
    const [currentUserEntry] = await db
      .select({ status: gamePlayers.status })
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, req.user!.id)
        )
      );

    const minPlayers = getMinPlayers(game.format);
    const confirmedCountNum = Number(confirmedCount);
    const waitlistCountNum = Number(waitlistCount);

    // Resolve captain names for training games
    let captainHomeName: string | null = null;
    let captainAwayName: string | null = null;
    if (game.captainHomeId) {
      const [ch] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, game.captainHomeId));
      captainHomeName = ch?.displayName ?? null;
    }
    if (game.captainAwayId) {
      const [ca] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, game.captainAwayId));
      captainAwayName = ca?.displayName ?? null;
    }

    res.json({
      ...game,
      confirmedCount: confirmedCountNum,
      waitlistCount: waitlistCountNum,
      minPlayers,
      thresholdMet: confirmedCountNum >= minPlayers,
      confirmedPlayers,
      waitlistedPlayers,
      currentUserStatus: currentUserEntry?.status ?? null,
      captainHomeName,
      captainAwayName,
    });
  } catch (error) {
    console.error('Error getting game:', error);
    res.status(500).json({ message: 'Failed to get game' });
  }
});

// PUT /api/games/:id - Update game (admin only)
gamesRouter.put('/:id', isAdmin, isVerified, validate(updateGameSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const updateData: Record<string, any> = { ...req.body };
    if (updateData.date) {
      updateData.date = new Date(updateData.date).toISOString();
    }
    // Don't allow status change via PUT
    delete updateData.status;

    const [updated] = await db
      .update(games)
      .set(updateData)
      .where(eq(games.id, gameId))
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'Game not found' });
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating game:', error);
    res.status(500).json({ message: 'Failed to update game' });
  }
});

// DELETE /api/games/:id - Cancel game (admin only, soft delete)
gamesRouter.delete('/:id', isAdmin, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Check current status
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId));

    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    if (game.status !== 'upcoming') {
      return res.status(400).json({ message: 'Only upcoming games can be cancelled' });
    }

    const [cancelled] = await db
      .update(games)
      .set({ status: 'cancelled' })
      .where(eq(games.id, gameId))
      .returning();

    res.json(cancelled);
  } catch (error) {
    console.error('Error cancelling game:', error);
    res.status(500).json({ message: 'Failed to cancel game' });
  }
});
