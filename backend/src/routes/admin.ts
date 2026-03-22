import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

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
