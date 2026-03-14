import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';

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
