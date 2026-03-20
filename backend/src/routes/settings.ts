import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { isAuthenticated } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { verifyUnsubscribeToken } from '../services/email.js';

// --- Schemas ---

const notificationSettingsSchema = z.object({
  emailNotifications: z.boolean(),
});

// --- Router ---

export const settingsRouter = Router();

// GET /api/settings/notifications - Get notification preferences
settingsRouter.get('/notifications', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const [user] = await db
      .select({ emailNotifications: users.emailNotifications })
      .from(users)
      .where(eq(users.id, req.user!.id));

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ emailNotifications: user.emailNotifications });
  } catch (error) {
    console.error('Error getting notification settings:', error);
    res.status(500).json({ message: 'Failed to get notification settings' });
  }
});

// PATCH /api/settings/notifications - Update notification preferences
settingsRouter.patch('/notifications', isAuthenticated, validate(notificationSettingsSchema), async (req: Request, res: Response) => {
  try {
    const { emailNotifications } = req.body;

    const [updated] = await db
      .update(users)
      .set({ emailNotifications })
      .where(eq(users.id, req.user!.id))
      .returning({ emailNotifications: users.emailNotifications });

    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ emailNotifications: updated.emailNotifications });
  } catch (error) {
    console.error('Error updating notification settings:', error);
    res.status(500).json({ message: 'Failed to update notification settings' });
  }
});

// GET /api/settings/unsubscribe - One-click unsubscribe (no auth required)
settingsRouter.get('/unsubscribe', async (req: Request, res: Response) => {
  try {
    const token = req.query.token as string;

    if (!token) {
      return res.status(400).json({ message: 'Token requerido' });
    }

    const userId = verifyUnsubscribeToken(token);
    if (userId === null) {
      return res.status(400).json({ message: 'Token invalido o expirado' });
    }

    await db
      .update(users)
      .set({ emailNotifications: false })
      .where(eq(users.id, userId));

    res.json({ message: 'Te has dado de baja correctamente' });
  } catch (error) {
    console.error('Error processing unsubscribe:', error);
    res.status(500).json({ message: 'Error al procesar la baja' });
  }
});
