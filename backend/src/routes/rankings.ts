import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { seasons } from '../db/schema.js';
import { eq, desc, isNull } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { gamesPlayedRows, goalsRows, mvpRows } from '../services/playerStats.js';

// --- Schemas ---

const createSeasonSchema = z.object({
  name: z.string().min(1).max(100),
  startDate: z.string().datetime(),
});

// --- Router ---

export const rankingsRouter = Router();

// GET /api/rankings -- Leaderboard data
rankingsRouter.get('/rankings', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const seasonParam = (req.query.season as string) || 'all';
    let seasonFilter: { startDate: string; endDate: string | null } | null = null;

    // Look up season if a specific ID is provided
    if (seasonParam !== 'all') {
      const seasonId = parseInt(seasonParam, 10);
      if (isNaN(seasonId)) {
        return res.status(400).json({ message: 'Invalid season ID' });
      }
      const [season] = await db
        .select()
        .from(seasons)
        .where(eq(seasons.id, seasonId));
      if (!season) {
        return res.status(404).json({ message: 'Season not found' });
      }
      seasonFilter = { startDate: season.startDate, endDate: season.endDate };
    }

    const gamesPlayed = await gamesPlayedRows(db, seasonFilter);
    const topScorers = await goalsRows(db, seasonFilter);
    const mostMvps = await mvpRows(db, seasonFilter);

    res.json({ gamesPlayed, topScorers, mostMvps });
  } catch (error) {
    console.error('Error getting rankings:', error);
    res.status(500).json({ message: 'Failed to get rankings' });
  }
});

// GET /api/seasons -- List all seasons
rankingsRouter.get('/seasons', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const allSeasons = await db
      .select()
      .from(seasons)
      .orderBy(desc(seasons.startDate));

    res.json(allSeasons);
  } catch (error) {
    console.error('Error listing seasons:', error);
    res.status(500).json({ message: 'Failed to list seasons' });
  }
});

// POST /api/seasons -- Create a new season (admin only)
rankingsRouter.post('/seasons', isAdmin, isVerified, validate(createSeasonSchema), async (req: Request, res: Response) => {
  try {
    const { name, startDate } = req.body;

    // Auto-close previous active season (endDate IS NULL)
    const [activeSeason] = await db
      .select()
      .from(seasons)
      .where(isNull(seasons.endDate));

    if (activeSeason) {
      await db
        .update(seasons)
        .set({ endDate: startDate })
        .where(eq(seasons.id, activeSeason.id));
    }

    // Insert new season
    const [created] = await db
      .insert(seasons)
      .values({
        name,
        startDate,
        createdBy: req.user!.id,
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating season:', error);
    res.status(500).json({ message: 'Failed to create season' });
  }
});
