import { Router, Request, Response } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { db } from '../db/index.js';
import {
  users,
  games,
  gamePlayers,
  playerGoals,
  mvpVotes,
  seasons,
  inviteTokens,
  recurringSchedules,
  scoreChangeHistory,
  verificationTokens,
} from '../db/schema.js';
import { ne, count } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

export const mockRouter = Router();

// --- POST /api/admin/mock/player ---

const createPlayerSchema = z.object({
  displayName: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 1, { message: 'displayName is required' })
    .refine((s) => s.length <= 100, { message: 'displayName is too long' }),
});

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'player';
}

function randomSuffix(): string {
  // 4 chars from [a-z0-9]
  const bytes = randomBytes(3);
  const hex = bytes.toString('hex'); // 6 hex chars; take 4
  return hex.slice(0, 4);
}

function randomPassword(): string {
  return randomBytes(24).toString('hex');
}

mockRouter.post(
  '/player',
  isAuthenticated,
  isAdmin,
  validate(createPlayerSchema),
  async (req: Request, res: Response) => {
    try {
      const displayName: string = req.body.displayName;
      const email = `${slugify(displayName)}-${randomSuffix()}@demo.local`;
      const passwordHash = await argon2.hash(randomPassword());

      const [created] = await db
        .insert(users)
        .values({
          email,
          displayName,
          passwordHash,
          emailVerified: true,
          role: 'player',
          technique: 3,
          stamina: 3,
          positioning: 3,
        })
        .returning({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        });

      res.status(201).json(created);
    } catch (err) {
      console.error('Error creating mock player:', err);
      res.status(500).json({ message: 'Failed to create mock player' });
    }
  }
);

// --- POST /api/admin/mock/wipe ---

mockRouter.post(
  '/wipe',
  isAuthenticated,
  isAdmin,
  async (req: Request, res: Response) => {
    try {
      const adminId = req.user!.id;

      const counts = await db.transaction(async (tx) => {
        async function countRows(table: any, where?: any): Promise<number> {
          const q = tx.select({ c: count() }).from(table);
          const rows = where ? await q.where(where) : await q;
          return Number(rows[0]?.c ?? 0);
        }

        // Count everything first, then delete children-before-parents.
        const mvpVotesDeleted = await countRows(mvpVotes);
        const playerGoalsDeleted = await countRows(playerGoals);
        const scoreChangesDeleted = await countRows(scoreChangeHistory);
        const gamePlayersDeleted = await countRows(gamePlayers);
        const gamesDeleted = await countRows(games);
        const verificationTokensDeleted = await countRows(verificationTokens);
        const inviteTokensDeleted = await countRows(inviteTokens);
        const schedulesDeleted = await countRows(recurringSchedules);
        const seasonsDeleted = await countRows(seasons);
        const usersDeleted = await countRows(users, ne(users.id, adminId));

        await tx.delete(mvpVotes);
        await tx.delete(playerGoals);
        await tx.delete(scoreChangeHistory);
        await tx.delete(gamePlayers);
        await tx.delete(games);
        await tx.delete(verificationTokens);
        await tx.delete(inviteTokens);
        await tx.delete(recurringSchedules);
        await tx.delete(seasons);
        await tx.delete(users).where(ne(users.id, adminId));

        return {
          usersDeleted,
          gamesDeleted,
          gamePlayersDeleted,
          playerGoalsDeleted,
          mvpVotesDeleted,
          seasonsDeleted,
          inviteTokensDeleted,
          verificationTokensDeleted,
          schedulesDeleted,
          scoreChangesDeleted,
        };
      });

      res.json(counts);
    } catch (err) {
      console.error('Error wiping mock data:', err);
      res.status(500).json({ message: 'Failed to wipe' });
    }
  }
);
