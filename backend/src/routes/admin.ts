import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, games, gamePlayers } from '../db/schema.js';
import { eq, and, count, sql, asc } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { broadcastRosterUpdate } from '../services/sse.js';

export const adminRouter = Router();

// POST /promote/:userId -- admin only
adminRouter.post('/promote/:userId', isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId as string, 10);

    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    // Check target user exists
    const [targetUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));

    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (targetUser.role === 'admin') {
      return res.status(400).json({ message: 'User is already an admin' });
    }

    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, userId));

    res.json({ message: `User ${targetUser.displayName} promoted to admin` });
  } catch (err) {
    console.error('Promotion error:', err);
    res.status(500).json({ message: 'Promotion failed' });
  }
});

// --- Tier Management ---

const tierSchema = z.object({
  tier: z.number().int().min(1).max(3),
});

// GET /api/admin/tiers -- list all users with tier data (admin only)
adminRouter.get('/tiers', isAuthenticated, isAdmin, async (_req: Request, res: Response) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        tier: users.tier,
      })
      .from(users);

    res.json(allUsers);
  } catch (err) {
    console.error('Error fetching tiers:', err);
    res.status(500).json({ message: 'Failed to fetch tiers' });
  }
});

// PUT /api/admin/tiers/:userId -- set tier for a user (admin only)
adminRouter.put('/tiers/:userId', isAuthenticated, isAdmin, validate(tierSchema), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId as string, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const { tier } = req.body;

    const [updated] = await db
      .update(users)
      .set({ tier })
      .where(eq(users.id, userId))
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: updated.id,
      displayName: updated.displayName,
      avatarUrl: updated.avatarUrl,
      tier: updated.tier,
    });
  } catch (err) {
    console.error('Error updating tier:', err);
    res.status(500).json({ message: 'Failed to update tier' });
  }
});

// GET /api/admin/players -- list all verified players (admin only)
adminRouter.get('/players', isAuthenticated, isAdmin, async (_req: Request, res: Response) => {
  try {
    const allPlayers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.emailVerified, true));

    res.json(allPlayers);
  } catch (err) {
    console.error('Error fetching players:', err);
    res.status(500).json({ message: 'Failed to fetch players' });
  }
});

// POST /api/admin/games/:id/add-player -- add a player to a game (admin only)
const addPlayerSchema = z.object({
  userId: z.number().int().positive(),
});

adminRouter.post('/games/:id/add-player', isAuthenticated, isAdmin, validate(addPlayerSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const { userId } = req.body;

    const result = await db.transaction(async (tx) => {
      // Verify game exists and is upcoming
      const [game] = await tx
        .select()
        .from(games)
        .where(eq(games.id, gameId));

      if (!game || game.status !== 'upcoming') {
        return { error: 'Game not available', status: 400 };
      }

      // Verify user exists
      const [user] = await tx
        .select()
        .from(users)
        .where(eq(users.id, userId));

      if (!user) {
        return { error: 'User not found', status: 404 };
      }

      // Check if already joined
      const existing = await tx
        .select()
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.userId, userId)
          )
        );

      if (existing.length > 0) {
        return { error: 'Player already in this game', status: 409 };
      }

      // Count confirmed players
      const [{ confirmedCount }] = await tx
        .select({ confirmedCount: count() })
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.status, 'confirmed')
          )
        );

      if (Number(confirmedCount) < game.maxPlayers) {
        await tx.insert(gamePlayers).values({
          gameId,
          userId,
          status: 'confirmed',
        });
        return { playerStatus: 'confirmed' as const, displayName: user.displayName };
      } else {
        // Add to waitlist
        const [{ maxPos }] = await tx
          .select({
            maxPos: sql<number>`coalesce(max(${gamePlayers.waitlistPosition}), 0)`,
          })
          .from(gamePlayers)
          .where(
            and(
              eq(gamePlayers.gameId, gameId),
              eq(gamePlayers.status, 'waitlisted')
            )
          );

        const position = Number(maxPos) + 1;
        await tx.insert(gamePlayers).values({
          gameId,
          userId,
          status: 'waitlisted',
          waitlistPosition: position,
        });
        return { playerStatus: 'waitlisted' as const, position, displayName: user.displayName };
      }
    });

    if ('error' in result) {
      return res.status(result.status as number).json({ message: result.error });
    }

    broadcastRosterUpdate(gameId, { action: 'join', userId: req.body.userId });

    res.json({ status: result.playerStatus, displayName: result.displayName, ...(result.playerStatus === 'waitlisted' ? { position: result.position } : {}) });
  } catch (err) {
    console.error('Error adding player to game:', err);
    res.status(500).json({ message: 'Failed to add player' });
  }
});
