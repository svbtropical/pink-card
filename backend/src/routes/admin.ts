import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, games, gamePlayers } from '../db/schema.js';
import { eq, and, count, sql, asc } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isOwner } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { broadcastRosterUpdate } from '../services/sse.js';
import { removePlayerFromGame } from '../services/rosterRemoval.js';
import { getMinPlayers } from './games.js';
import {
  debounceNotification,
  notifyRemovedFromGame,
  notifyThresholdDropped,
  notifyWaitlistPromotion,
} from '../services/notifications.js';
import { deleteAccount } from '../services/accountDeletion.js';
import { computeGlobalRating } from '../lib/rating.js';

export const adminRouter = Router();

// POST /promote/:userId -- owner only
adminRouter.post('/promote/:userId', isAuthenticated, isOwner, async (req: Request, res: Response) => {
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

    // Owners are never promotable to plain admin -- otherwise the owner could
    // be permanently demoted, and nobody would be left who can grant or
    // revoke admin.
    if (targetUser.role === 'owner') {
      return res.status(400).json({ message: 'The owner cannot be demoted' });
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

// POST /demote/:userId -- owner only
adminRouter.post('/demote/:userId', isAuthenticated, isOwner, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId as string, 10);

    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const [targetUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));

    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Owners are never demotable -- otherwise the last owner could be removed
    // and nobody would be left who can grant admin.
    if (targetUser.role === 'owner') {
      return res.status(400).json({ message: 'The owner cannot be demoted' });
    }

    if (targetUser.role === 'player') {
      return res.status(400).json({ message: 'User is not an admin' });
    }

    await db
      .update(users)
      .set({ role: 'player' })
      .where(eq(users.id, userId));

    res.json({ message: `Admin revoked from ${targetUser.displayName}` });
  } catch (err) {
    console.error('Demotion error:', err);
    res.status(500).json({ message: 'Demotion failed' });
  }
});

// DELETE /users/:userId -- owner only. Destructive, hence the required reason
// and the narrower gate: admins manage sanctions, only the owner removes people.
const deleteAccountSchema = z.object({
  reason: z.string().trim().min(1, 'Se requiere un motivo').max(500),
});

adminRouter.delete(
  '/users/:userId',
  isAuthenticated,
  isOwner,
  validate(deleteAccountSchema),
  async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId as string, 10);
      if (isNaN(userId)) {
        return res.status(400).json({ message: 'Invalid user ID' });
      }

      const result = await deleteAccount(db, {
        userId,
        deletedBy: req.user!.id,
        reason: req.body.reason,
      });

      if (!result.ok) {
        const messages = {
          not_found: 'User not found',
          self: 'You cannot delete your own account',
          owner: 'The owner cannot be deleted',
        } as const;
        return res
          .status(result.code === 'not_found' ? 404 : 400)
          .json({ message: messages[result.code] });
      }

      res.json({
        method: result.method,
        message: result.method === 'deleted'
          ? 'Cuenta eliminada'
          : 'Cuenta anonimizada (conserva el historial de partidos)',
      });
    } catch (err) {
      console.error('Account deletion error:', err);
      res.status(500).json({ message: 'Account deletion failed' });
    }
  }
);

// GET /users -- owner only; drives the admin-management UI
adminRouter.get('/users', isAuthenticated, isOwner, async (_req: Request, res: Response) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .orderBy(asc(users.displayName));

    res.json(allUsers);
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// --- Rating Management ---

const ratingSchema = z
  .object({
    technique: z.number().int().min(1).max(5).optional(),
    stamina: z.number().int().min(1).max(5).optional(),
    positioning: z.number().int().min(1).max(5).optional(),
  })
  .refine(
    (data) => data.technique !== undefined || data.stamina !== undefined || data.positioning !== undefined,
    { message: 'At least one of technique, stamina, or positioning must be provided' }
  );

// GET /api/admin/ratings -- list all users with rating data (admin only)
adminRouter.get('/ratings', isAuthenticated, isAdmin, async (_req: Request, res: Response) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        technique: users.technique,
        stamina: users.stamina,
        positioning: users.positioning,
      })
      .from(users);

    res.json(
      allUsers.map((u) => ({
        ...u,
        globalRating: computeGlobalRating(u.technique, u.stamina, u.positioning),
      }))
    );
  } catch (err) {
    console.error('Error fetching ratings:', err);
    res.status(500).json({ message: 'Failed to fetch ratings' });
  }
});

// PUT /api/admin/ratings/:userId -- partial update of rating fields (admin only)
adminRouter.put('/ratings/:userId', isAuthenticated, isAdmin, validate(ratingSchema), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId as string, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const updates: Partial<{ technique: number; stamina: number; positioning: number }> = {};
    if (req.body.technique !== undefined) updates.technique = req.body.technique;
    if (req.body.stamina !== undefined) updates.stamina = req.body.stamina;
    if (req.body.positioning !== undefined) updates.positioning = req.body.positioning;

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: updated.id,
      displayName: updated.displayName,
      avatarUrl: updated.avatarUrl,
      technique: updated.technique,
      stamina: updated.stamina,
      positioning: updated.positioning,
      globalRating: computeGlobalRating(updated.technique, updated.stamina, updated.positioning),
    });
  } catch (err) {
    console.error('Error updating rating:', err);
    res.status(500).json({ message: 'Failed to update rating' });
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

// DELETE /api/admin/games/:id/players/:userId -- take a player off a game
// (admin only). The mirror of add-player: an admin who adds the wrong person
// has to be able to undo it, otherwise they sit on a slot nobody else can take.
adminRouter.delete('/games/:id/players/:userId', isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    const userId = parseInt(req.params.userId as string, 10);
    if (isNaN(gameId) || isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid game or user ID' });
    }

    const [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game || game.status !== 'upcoming') {
      return res.status(400).json({ message: 'Game not available' });
    }

    const [user] = await db
      .select({ displayName: users.displayName })
      .from(users)
      .where(eq(users.id, userId));

    const result = await removePlayerFromGame(db, gameId, userId);

    if (!result.found) {
      return res.status(404).json({ message: 'Player is not in this game' });
    }

    broadcastRosterUpdate(gameId, { action: 'leave', userId });

    await notifyRemovedFromGame(gameId, userId);

    if (result.wasConfirmed) {
      const minPlayers = getMinPlayers(result.gameFormat);
      const newConfirmed = result.promotedUserId
        ? result.prevConfirmedCount
        : result.prevConfirmedCount - 1;

      if (result.prevConfirmedCount >= minPlayers && newConfirmed < minPlayers) {
        debounceNotification(`threshold-dropped:${gameId}`, 30000, () =>
          notifyThresholdDropped(gameId, userId)
        );
      }

      if (result.promotedUserId) {
        debounceNotification(`promotion:${gameId}:${result.promotedUserId}`, 30000, () =>
          notifyWaitlistPromotion(gameId, result.promotedUserId!)
        );
      }
    }

    res.json({ message: 'Player removed', displayName: user?.displayName ?? null });
  } catch (err) {
    console.error('Error removing player from game:', err);
    res.status(500).json({ message: 'Failed to remove player' });
  }
});
