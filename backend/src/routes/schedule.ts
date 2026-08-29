import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { recurringSchedules } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { nextOccurrence } from '../services/scheduleOccurrence.js';
import { gameExistsForOccurrence } from '../services/scheduledGames.js';

// --- Schema ---

const scheduleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm format'),
  location: z.string().min(1).max(255),
  format: z.enum(['5v5', '7v7', '11v11']),
  active: z.boolean(),
});

// --- Router ---

export const scheduleRouter = Router();

// GET /api/schedule - Get all schedules (any authenticated user)
scheduleRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const rows = await db.select().from(recurringSchedules);
    res.json(rows);
  } catch (error) {
    console.error('Error getting schedules:', error);
    res.status(500).json({ message: 'Failed to get schedules' });
  }
});

// GET /api/schedule/next - Next occurrence of each active schedule that does
// not yet have a game. Used by the "próximo entrenamiento" preview card.
scheduleRouter.get('/next', async (_req: Request, res: Response) => {
  try {
    const active = await db
      .select()
      .from(recurringSchedules)
      .where(eq(recurringSchedules.active, true));

    const now = new Date();
    const previews = [];

    for (const schedule of active) {
      try {
        const { gameDate, opensAt } = nextOccurrence(schedule, now);

        // If the game already exists, the real card is showing — never duplicate it.
        // Same helper the scheduler uses for idempotency, so the two cannot disagree.
        if (await gameExistsForOccurrence(schedule, gameDate)) continue;

        previews.push({
          scheduleId: schedule.id,
          gameDate: gameDate.toISOString(),
          opensAt: opensAt.toISOString(),
          location: schedule.location,
          format: schedule.format,
          category: 'training' as const,
        });
      } catch (err) {
        console.error(`Error processing schedule #${schedule.id}:`, err);
        continue;
      }
    }

    previews.sort((a, b) => a.gameDate.localeCompare(b.gameDate));
    res.json(previews);
  } catch (error) {
    console.error('Error getting next scheduled games:', error);
    res.status(500).json({ message: 'Failed to get next scheduled games' });
  }
});

// POST /api/schedule - Create a new schedule (admin only)
scheduleRouter.post('/', isAdmin, validate(scheduleSchema), async (req: Request, res: Response) => {
  try {
    const { dayOfWeek, time, location, format, active } = req.body;

    const [schedule] = await db.insert(recurringSchedules).values({
      dayOfWeek,
      time,
      location,
      format,
      active,
      createdBy: req.user!.id,
    }).returning();

    res.status(201).json(schedule);
  } catch (error) {
    console.error('Error creating schedule:', error);
    res.status(500).json({ message: 'Failed to create schedule' });
  }
});

// PUT /api/schedule/:id - Update a schedule (admin only)
scheduleRouter.put('/:id', isAdmin, validate(scheduleSchema), async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid schedule ID' });
    }

    const { dayOfWeek, time, location, format, active } = req.body;

    const [updated] = await db
      .update(recurringSchedules)
      .set({ dayOfWeek, time, location, format, active, updatedAt: new Date().toISOString() })
      .where(eq(recurringSchedules.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating schedule:', error);
    res.status(500).json({ message: 'Failed to update schedule' });
  }
});

// DELETE /api/schedule/:id - Delete a schedule (admin only)
scheduleRouter.delete('/:id', isAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid schedule ID' });
    }

    const [deleted] = await db
      .delete(recurringSchedules)
      .where(eq(recurringSchedules.id, id))
      .returning();

    if (!deleted) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    res.json({ message: 'Schedule deleted' });
  } catch (error) {
    console.error('Error deleting schedule:', error);
    res.status(500).json({ message: 'Failed to delete schedule' });
  }
});
