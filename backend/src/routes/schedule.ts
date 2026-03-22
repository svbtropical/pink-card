import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { recurringSchedules } from '../db/schema.js';
import { isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

// --- Schema ---

const upsertScheduleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm format'),
  location: z.string().min(1).max(255),
  format: z.enum(['5v5', '7v7', '11v11']),
  active: z.boolean(),
});

// --- Router ---

export const scheduleRouter = Router();

// GET /api/schedule - Get the current schedule (any authenticated user)
scheduleRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const rows = await db.select().from(recurringSchedules).limit(1);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'No schedule configured' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('Error getting schedule:', error);
    res.status(500).json({ message: 'Failed to get schedule' });
  }
});

// PUT /api/schedule - Upsert the single schedule (admin only)
scheduleRouter.put('/', isAdmin, validate(upsertScheduleSchema), async (req: Request, res: Response) => {
  try {
    const { dayOfWeek, time, location, format, active } = req.body;

    // Delete all existing schedules (single-row pattern)
    await db.delete(recurringSchedules);

    // Insert the new schedule
    const [schedule] = await db.insert(recurringSchedules).values({
      dayOfWeek,
      time,
      location,
      format,
      active,
      createdBy: req.user!.id,
    }).returning();

    res.json(schedule);
  } catch (error) {
    console.error('Error updating schedule:', error);
    res.status(500).json({ message: 'Failed to update schedule' });
  }
});
