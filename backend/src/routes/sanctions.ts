import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, sanctions, bans } from '../db/schema.js';
import { eq, asc } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getStatus, issueSanction, deleteSanction, liftBan, getUserHistory } from '../services/sanctionsService.js';

export const sanctionsRouter = Router();

const issueSchema = z.object({
  level: z.enum(['small', 'medium', 'severe']),
  reason: z.string().trim().min(1, 'Reason is required'),
  isExpulsion: z.boolean().optional().default(false),
});

// --- Self ---
sanctionsRouter.get('/me', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const history = await getUserHistory(userId);
    const status = await getStatus(userId);
    res.json({ ...history, status });
  } catch (e) {
    console.error('Error getting own sanctions:', e);
    res.status(500).json({ message: 'Failed to load sanctions' });
  }
});

// --- Admin ---
sanctionsRouter.get('/admin/overview', isAdmin, async (_req: Request, res: Response) => {
  try {
    const players = await db.select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl })
      .from(users).orderBy(asc(users.displayName));
    const rows = await Promise.all(players.map(async (p) => {
      const status = await getStatus(p.id);
      return {
        ...p,
        activePoints: status.activePoints,
        isBanned: status.isBanned,
        isExpelled: status.isExpelled,
        banType: status.currentBan?.type ?? null,
        bannedUntil: status.currentBan?.endAt ?? null,
        gamesRemaining: status.gamesRemaining,
      };
    }));
    res.json(rows);
  } catch (e) {
    console.error('Error getting sanctions overview:', e);
    res.status(500).json({ message: 'Failed to load overview' });
  }
});

sanctionsRouter.get('/admin/user/:id', isAdmin, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) return res.status(400).json({ message: 'Invalid user ID' });
    const [user] = await db.select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl })
      .from(users).where(eq(users.id, userId));
    if (!user) return res.status(404).json({ message: 'User not found' });
    const history = await getUserHistory(userId);
    const status = await getStatus(userId);
    res.json({ user, ...history, status });
  } catch (e) {
    console.error('Error getting user sanctions:', e);
    res.status(500).json({ message: 'Failed to load user sanctions' });
  }
});

sanctionsRouter.post('/admin/user/:id', isAdmin, validate(issueSchema), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) return res.status(400).json({ message: 'Invalid user ID' });
    const { level, reason, isExpulsion } = req.body;
    if (isExpulsion && level !== 'severe') {
      return res.status(400).json({ message: 'Only severe sanctions can be expulsions' });
    }
    const result = await issueSanction({ userId, level, reason, isExpulsion, issuedBy: req.user!.id });
    res.status(201).json(result);
  } catch (e) {
    console.error('Error issuing sanction:', e);
    res.status(500).json({ message: 'Failed to issue sanction' });
  }
});

sanctionsRouter.delete('/admin/:id', isAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) return res.status(400).json({ message: 'Invalid sanction ID' });
    const result = await deleteSanction(id);
    if (!result.ok) {
      const status = result.reason === 'not_found' ? 404 : 400;
      const message = result.reason === 'consumed'
        ? 'No se puede borrar una sanción ya aplicada en un baneo'
        : 'Sanción no encontrada';
      return res.status(status).json({ message });
    }
    res.json({ message: 'Sanción eliminada' });
  } catch (e) {
    console.error('Error deleting sanction:', e);
    res.status(500).json({ message: 'Failed to delete sanction' });
  }
});

sanctionsRouter.post('/admin/ban/:id/lift', isAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) return res.status(400).json({ message: 'Invalid ban ID' });
    const lifted = await liftBan(id, req.user!.id);
    if (!lifted) return res.status(404).json({ message: 'Ban not found or already lifted' });
    res.json(lifted);
  } catch (e) {
    console.error('Error lifting ban:', e);
    res.status(500).json({ message: 'Failed to lift ban' });
  }
});
