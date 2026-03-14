import { Router, Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { inviteTokens } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';

export const inviteRouter = Router();

const INVITE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

// POST /generate -- admin only
inviteRouter.post('/generate', isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const token = nanoid(64);
    const expiresAt = new Date(Date.now() + INVITE_TTL);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    await db.insert(inviteTokens).values({
      token,
      createdBy: req.user!.id,
      expiresAt: expiresAt.toISOString(),
    });

    res.json({
      inviteUrl: `${frontendUrl}/register?invite=${token}`,
      token,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    console.error('Invite generation error:', err);
    res.status(500).json({ message: 'Failed to generate invite' });
  }
});

// GET /validate/:token
inviteRouter.get('/validate/:token', async (req: Request, res: Response) => {
  try {
    const token = req.params.token as string;

    const [invite] = await db
      .select()
      .from(inviteTokens)
      .where(eq(inviteTokens.token, token));

    if (!invite) {
      return res.json({ valid: false, reason: 'Invite not found' });
    }

    if (invite.usedBy) {
      return res.json({ valid: false, reason: 'Invite already used' });
    }

    if (new Date(invite.expiresAt) < new Date()) {
      return res.json({ valid: false, reason: 'Invite expired' });
    }

    res.json({ valid: true });
  } catch (err) {
    console.error('Invite validation error:', err);
    res.status(500).json({ message: 'Validation failed' });
  }
});
