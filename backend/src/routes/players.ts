import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { users, seasons } from '../db/schema.js';
import { eq, asc } from 'drizzle-orm';
import { isAuthenticated, isVerified } from '../middleware/auth.js';
import { playerTotals, type SeasonWindow } from '../services/playerStats.js';

export const playersRouter = Router();

// GET /api/players -- the roster, visible to every verified user.
// Deliberately narrow: no email, no role, and never any rating fields.
playersRouter.get('/', isAuthenticated, isVerified, async (_req: Request, res: Response) => {
  try {
    const roster = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.emailVerified, true))
      .orderBy(asc(users.displayName));

    res.json(roster);
  } catch (err) {
    console.error('Error fetching players:', err);
    res.status(500).json({ message: 'Failed to fetch players' });
  }
});

// GET /api/players/:id/stats?season=<id|all>
playersRouter.get('/:id/stats', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid player ID' });
    }

    const seasonParam = (req.query.season as string) || 'all';
    let season: SeasonWindow = null;

    if (seasonParam !== 'all') {
      const seasonId = parseInt(seasonParam, 10);
      if (isNaN(seasonId)) {
        return res.status(400).json({ message: 'Invalid season ID' });
      }
      const [found] = await db.select().from(seasons).where(eq(seasons.id, seasonId));
      if (!found) {
        return res.status(404).json({ message: 'Season not found' });
      }
      season = { startDate: found.startDate, endDate: found.endDate };
    }

    const totals = await playerTotals(db, userId, season);
    res.json(totals);
  } catch (err) {
    console.error('Error fetching player stats:', err);
    res.status(500).json({ message: 'Failed to fetch player stats' });
  }
});
