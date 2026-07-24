import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { games, gamePlayers, users, playerGoals, mvpVotes, scoreChangeHistory } from '../db/schema.js';
import { eq, and, desc, sql } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

// --- Schemas ---

const updateScoreSchema = z.object({
  scoreHome: z.number().int().min(0),
  scoreAway: z.number().int().min(0),
});

const goalsSchema = z.object({
  goals: z.number().int().min(0).max(50),
});

const mvpVoteSchema = z.object({
  voteeId: z.number().int().positive(),
});

// --- Helper: auto-transition game status ---

async function autoTransitionGame(game: any): Promise<any> {
  if (game.status === 'upcoming' && new Date(game.date) < new Date()) {
    const [updated] = await db
      .update(games)
      .set({ status: 'completed' })
      .where(eq(games.id, game.id))
      .returning();
    return updated || { ...game, status: 'completed' };
  }
  return game;
}

// --- Helper: verify attendee ---

async function verifyAttendee(gameId: number, userId: number): Promise<any | null> {
  const [attendance] = await db
    .select()
    .from(gamePlayers)
    .where(
      and(
        eq(gamePlayers.gameId, gameId),
        eq(gamePlayers.userId, userId),
        eq(gamePlayers.status, 'confirmed')
      )
    );
  return attendance || null;
}

// --- Router ---

export const statsRouter = Router();

// POST /api/games/:id/score -- Set/update game score (any attendee)
statsRouter.post('/:id/score', isAuthenticated, isVerified, validate(updateScoreSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Fetch game
    let [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    // Auto-transition if past-dated
    game = await autoTransitionGame(game);

    // Stats are meaningless for a cancelled game
    if (game.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot enter stats for a cancelled game' });
    }

    // Verify user is attendee
    const attendance = await verifyAttendee(gameId, req.user!.id);
    if (!attendance) {
      return res.status(403).json({ message: 'Only attendees can enter scores' });
    }

    const { scoreHome, scoreAway } = req.body;
    const result = scoreHome > scoreAway ? 'W' : scoreHome < scoreAway ? 'L' : 'D';

    // Log change history if score already existed
    if (game.scoreHome !== null) {
      await db.insert(scoreChangeHistory).values({
        gameId,
        changedBy: req.user!.id,
        fieldChanged: 'score',
        oldValue: `${game.scoreHome}-${game.scoreAway}`,
        newValue: `${scoreHome}-${scoreAway}`,
      });
    }

    // Update game with score
    const [updated] = await db
      .update(games)
      .set({ scoreHome, scoreAway, result, status: 'completed' })
      .where(eq(games.id, gameId))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error setting score:', error);
    res.status(500).json({ message: 'Failed to set score' });
  }
});

// GET /api/games/:id/score-history -- Get score change audit log
statsRouter.get('/:id/score-history', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const history = await db
      .select({
        id: scoreChangeHistory.id,
        fieldChanged: scoreChangeHistory.fieldChanged,
        oldValue: scoreChangeHistory.oldValue,
        newValue: scoreChangeHistory.newValue,
        changedBy: scoreChangeHistory.changedBy,
        displayName: users.displayName,
        targetUserId: scoreChangeHistory.targetUserId,
        createdAt: scoreChangeHistory.createdAt,
      })
      .from(scoreChangeHistory)
      .innerJoin(users, eq(scoreChangeHistory.changedBy, users.id))
      .where(eq(scoreChangeHistory.gameId, gameId))
      .orderBy(desc(scoreChangeHistory.createdAt));

    res.json(history);
  } catch (error) {
    console.error('Error getting score history:', error);
    res.status(500).json({ message: 'Failed to get score history' });
  }
});

// POST /api/games/:id/goals -- Attendee upserts own goals
statsRouter.post('/:id/goals', isAuthenticated, isVerified, validate(goalsSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Fetch game
    let [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    game = await autoTransitionGame(game);

    // Stats are meaningless for a cancelled game
    if (game.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot enter stats for a cancelled game' });
    }

    // Verify attendee
    const attendance = await verifyAttendee(gameId, req.user!.id);
    if (!attendance) {
      return res.status(403).json({ message: 'Only attendees can enter goals' });
    }

    const { goals } = req.body;
    const userId = req.user!.id;

    // Upsert: INSERT ... ON CONFLICT DO UPDATE
    const [result] = await db
      .insert(playerGoals)
      .values({ gameId, userId, goals })
      .onConflictDoUpdate({
        target: [playerGoals.gameId, playerGoals.userId],
        set: { goals, updatedAt: sql`(datetime('now'))` },
      })
      .returning();

    res.json(result);
  } catch (error) {
    console.error('Error setting goals:', error);
    res.status(500).json({ message: 'Failed to set goals' });
  }
});

// PUT /api/games/:id/goals/:userId -- Admin edits player goals
statsRouter.put('/:id/goals/:userId', isAdmin, isVerified, validate(goalsSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    const targetUserId = parseInt(req.params.userId as string, 10);
    if (isNaN(gameId) || isNaN(targetUserId)) {
      return res.status(400).json({ message: 'Invalid ID' });
    }

    // Fetch game
    let [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    game = await autoTransitionGame(game);

    // Stats are meaningless for a cancelled game
    if (game.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot enter stats for a cancelled game' });
    }

    // Verify target user was an attendee
    const attendance = await verifyAttendee(gameId, targetUserId);
    if (!attendance) {
      return res.status(400).json({ message: 'Target user is not an attendee' });
    }

    const { goals } = req.body;

    // Upsert goals
    const [result] = await db
      .insert(playerGoals)
      .values({ gameId, userId: targetUserId, goals })
      .onConflictDoUpdate({
        target: [playerGoals.gameId, playerGoals.userId],
        set: { goals, updatedAt: sql`(datetime('now'))` },
      })
      .returning();

    // Log change history
    await db.insert(scoreChangeHistory).values({
      gameId,
      changedBy: req.user!.id,
      fieldChanged: 'playerGoals',
      oldValue: null,
      newValue: String(goals),
      targetUserId,
    });

    res.json(result);
  } catch (error) {
    console.error('Error editing goals:', error);
    res.status(500).json({ message: 'Failed to edit goals' });
  }
});

// POST /api/games/:id/mvp-vote -- Cast MVP vote
statsRouter.post('/:id/mvp-vote', isAuthenticated, isVerified, validate(mvpVoteSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const voterId = req.user!.id;
    const { voteeId } = req.body;

    // Fetch game
    let [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    game = await autoTransitionGame(game);

    // Stats are meaningless for a cancelled game
    if (game.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot enter stats for a cancelled game' });
    }

    // Cannot vote for self
    if (voterId === voteeId) {
      return res.status(400).json({ message: 'Cannot vote for yourself' });
    }

    // Verify both voter and votee are attendees
    const attendees = await db
      .select({ userId: gamePlayers.userId })
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));
    const attendeeIds = attendees.map(a => a.userId);

    if (!attendeeIds.includes(voterId)) {
      return res.status(403).json({ message: 'Only attendees can vote' });
    }
    if (!attendeeIds.includes(voteeId)) {
      return res.status(400).json({ message: 'Can only vote for attendees' });
    }

    // Insert vote (unique constraint prevents double voting)
    try {
      const [vote] = await db
        .insert(mvpVotes)
        .values({ gameId, voterId, voteeId })
        .returning();
      res.status(201).json(vote);
    } catch (err: any) {
      if (err.message?.includes('UNIQUE constraint') || err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ message: 'You have already voted for this game' });
      }
      throw err;
    }
  } catch (error) {
    console.error('Error casting MVP vote:', error);
    res.status(500).json({ message: 'Failed to cast vote' });
  }
});

// GET /api/games/:id/stats -- Full game stats
statsRouter.get('/:id/stats', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Fetch game
    const [game] = await db.select().from(games).where(eq(games.id, gameId));
    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    // Player goals with user info
    const goals = await db
      .select({
        userId: playerGoals.userId,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        goals: playerGoals.goals,
      })
      .from(playerGoals)
      .innerJoin(users, eq(playerGoals.userId, users.id))
      .where(eq(playerGoals.gameId, gameId))
      .orderBy(desc(playerGoals.goals));

    // MVP votes with voter/votee names
    const votes = await db
      .select({
        voterId: mvpVotes.voterId,
        voterName: sql<string>`voter.display_name`.as('voterName'),
        voteeId: mvpVotes.voteeId,
        voteeName: sql<string>`votee.display_name`.as('voteeName'),
      })
      .from(mvpVotes)
      .innerJoin(sql`${users} as voter`, sql`voter.id = ${mvpVotes.voterId}`)
      .innerJoin(sql`${users} as votee`, sql`votee.id = ${mvpVotes.voteeId}`)
      .where(eq(mvpVotes.gameId, gameId));

    // Compute MVP winners from votes
    const voteCounts: Record<number, { userId: number; displayName: string; avatarUrl: string | null; voteCount: number }> = {};
    for (const vote of votes) {
      if (!voteCounts[vote.voteeId]) {
        voteCounts[vote.voteeId] = { userId: vote.voteeId, displayName: vote.voteeName, avatarUrl: null, voteCount: 0 };
      }
      voteCounts[vote.voteeId].voteCount++;
    }

    const allCandidates = Object.values(voteCounts);
    const maxVotes = Math.max(0, ...allCandidates.map(c => c.voteCount));
    const mvpWinners = maxVotes > 0 ? allCandidates.filter(c => c.voteCount === maxVotes) : [];

    res.json({
      score: { scoreHome: game.scoreHome, scoreAway: game.scoreAway, result: game.result },
      playerGoals: goals,
      mvpVotes: votes,
      mvpWinners,
    });
  } catch (error) {
    console.error('Error getting game stats:', error);
    res.status(500).json({ message: 'Failed to get game stats' });
  }
});
