import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { games, gamePlayers, users } from '../db/schema.js';
import { eq, and, count, sql, asc, desc } from 'drizzle-orm';
import { isAuthenticated, isVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { broadcastRosterUpdate, sseHandler } from '../services/sse.js';
import { getMinPlayers } from './games.js';
import { debounceNotification, notifyThresholdReached, notifyThresholdDropped, notifyWaitlistPromotion } from '../services/notifications.js';
import { getStatus } from '../services/sanctionsService.js';

// --- Schemas ---

const ballSchema = z.object({
  bringingBall: z.boolean(),
});

// --- Router ---

export const rosterRouter = Router();

// POST /api/games/:id/join - Join a game (authenticated, verified)
rosterRouter.post('/:id/join', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const userId = req.user!.id;

    const sanctionStatus = await getStatus(userId);
    if (sanctionStatus.isBanned) {
      return res.status(403).json({
        message: sanctionStatus.isExpelled
          ? 'Has sido expulsado y no puedes unirte a partidos'
          : 'Estás sancionado y no puedes unirte a partidos',
        banType: sanctionStatus.currentBan?.type ?? null,     // 'games' | 'time' | 'permanent'
        bannedUntil: sanctionStatus.currentBan?.endAt ?? null, // set for 'time' bans
        gamesRemaining: sanctionStatus.gamesRemaining,         // set for 'games' bans
      });
    }

    const result = await db.transaction(async (tx) => {
      // SQLite serializes writes, so no explicit row locking needed
      const [game] = await tx
        .select()
        .from(games)
        .where(eq(games.id, gameId));

      if (!game || game.status !== 'upcoming') {
        return { error: 'Game not available', status: 400 };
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
        return { error: 'Already joined this game', status: 409 };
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

      const prevConfirmed = Number(confirmedCount);

      if (prevConfirmed < game.maxPlayers) {
        // Add as confirmed
        await tx.insert(gamePlayers).values({
          gameId,
          userId,
          status: 'confirmed',
        });
        return { status: 'confirmed' as const, prevConfirmedCount: prevConfirmed, gameFormat: game.format };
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
        return { status: 'waitlisted' as const, position };
      }
    });

    if ('error' in result) {
      return res.status(result.status as number).json({ message: result.error });
    }

    // Broadcast roster update after transaction commits
    broadcastRosterUpdate(gameId, { action: 'join', userId });

    // Check for threshold crossing upward (NOTF-02)
    if (result.status === 'confirmed' && 'prevConfirmedCount' in result) {
      const minPlayers = getMinPlayers(result.gameFormat);
      const prevCount = result.prevConfirmedCount;
      if (prevCount < minPlayers && prevCount + 1 >= minPlayers) {
        debounceNotification(`threshold-reached:${gameId}`, 30000, () =>
          notifyThresholdReached(gameId, userId)
        );
      }
    }

    res.json({ status: result.status, ...(result.status === 'waitlisted' && 'position' in result ? { position: result.position } : {}) });
  } catch (error) {
    console.error('Error joining game:', error);
    res.status(500).json({ message: 'Failed to join game' });
  }
});

// DELETE /api/games/:id/leave - Leave a game (authenticated, verified)
rosterRouter.delete('/:id/leave', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const userId = req.user!.id;

    const txResult = await db.transaction(async (tx) => {
      // Find the player's entry
      const [entry] = await tx
        .select()
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.userId, userId)
          )
        );

      if (!entry) {
        return { found: false as const };
      }

      // Get game format for threshold calculation
      const [game] = await tx
        .select()
        .from(games)
        .where(eq(games.id, gameId));

      // Count confirmed before deletion
      const [{ confirmedCount }] = await tx
        .select({ confirmedCount: count() })
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.status, 'confirmed')
          )
        );

      const prevConfirmedCount = Number(confirmedCount);

      // Delete the entry
      await tx
        .delete(gamePlayers)
        .where(eq(gamePlayers.id, entry.id));

      let promotedUserId: number | null = null;

      // If the player was confirmed, auto-promote from waitlist
      if (entry.status === 'confirmed') {
        // Find first waitlisted player (lowest position)
        const [firstWaitlisted] = await tx
          .select()
          .from(gamePlayers)
          .where(
            and(
              eq(gamePlayers.gameId, gameId),
              eq(gamePlayers.status, 'waitlisted')
            )
          )
          .orderBy(asc(gamePlayers.waitlistPosition))
          .limit(1);

        if (firstWaitlisted) {
          promotedUserId = firstWaitlisted.userId;

          // Promote to confirmed
          await tx
            .update(gamePlayers)
            .set({ status: 'confirmed', waitlistPosition: null })
            .where(eq(gamePlayers.id, firstWaitlisted.id));

          // Re-number remaining waitlist positions
          const remainingWaitlisted = await tx
            .select()
            .from(gamePlayers)
            .where(
              and(
                eq(gamePlayers.gameId, gameId),
                eq(gamePlayers.status, 'waitlisted')
              )
            )
            .orderBy(asc(gamePlayers.waitlistPosition));

          for (let i = 0; i < remainingWaitlisted.length; i++) {
            await tx
              .update(gamePlayers)
              .set({ waitlistPosition: i + 1 })
              .where(eq(gamePlayers.id, remainingWaitlisted[i].id));
          }
        }
      }

      return {
        found: true as const,
        wasConfirmed: entry.status === 'confirmed',
        prevConfirmedCount,
        promotedUserId,
        gameFormat: game?.format || '5v5',
      };
    });

    // Broadcast roster update
    broadcastRosterUpdate(gameId, { action: 'leave', userId });

    // Check for notifications after transaction
    if (txResult.found && txResult.wasConfirmed) {
      const minPlayers = getMinPlayers(txResult.gameFormat);
      // New confirmed count: -1 for leaving, +1 if someone promoted
      const newConfirmed = txResult.promotedUserId
        ? txResult.prevConfirmedCount - 1 + 1
        : txResult.prevConfirmedCount - 1;

      if (txResult.prevConfirmedCount >= minPlayers && newConfirmed < minPlayers) {
        debounceNotification(`threshold-dropped:${gameId}`, 30000, () =>
          notifyThresholdDropped(gameId, userId)
        );
      }

      if (txResult.promotedUserId) {
        debounceNotification(`promotion:${gameId}:${txResult.promotedUserId}`, 30000, () =>
          notifyWaitlistPromotion(gameId, txResult.promotedUserId!)
        );
      }
    }

    res.json({ message: 'Left the game' });
  } catch (error) {
    console.error('Error leaving game:', error);
    res.status(500).json({ message: 'Failed to leave game' });
  }
});

// GET /api/games/:id/roster - Get roster (authenticated, verified)
rosterRouter.get('/:id/roster', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Get game info for format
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
    const confirmed = await db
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
    const waitlisted = await db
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

    const minPlayers = getMinPlayers(game.format);
    const confirmedCountNum = Number(confirmedCount);
    const waitlistCountNum = Number(waitlistCount);

    res.json({
      confirmed,
      waitlisted,
      confirmedCount: confirmedCountNum,
      waitlistCount: waitlistCountNum,
      maxPlayers: game.maxPlayers,
      minPlayers,
      thresholdMet: confirmedCountNum >= minPlayers,
    });
  } catch (error) {
    console.error('Error getting roster:', error);
    res.status(500).json({ message: 'Failed to get roster' });
  }
});

// PATCH /api/games/:id/ball - Toggle ball-bringing flag (authenticated, verified)
rosterRouter.patch('/:id/ball', isAuthenticated, isVerified, validate(ballSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const userId = req.user!.id;
    const { bringingBall } = req.body;

    const [updated] = await db
      .update(gamePlayers)
      .set({ bringingBall })
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, userId)
        )
      )
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'Not in this game' });
    }

    // Broadcast roster update
    broadcastRosterUpdate(gameId, { action: 'ball_toggle', userId, bringingBall });

    res.json(updated);
  } catch (error) {
    console.error('Error toggling ball flag:', error);
    res.status(500).json({ message: 'Failed to toggle ball flag' });
  }
});

// GET /api/games/:id/events - SSE endpoint (authenticated)
rosterRouter.get('/:id/events', isAuthenticated, sseHandler);
