import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { games, gamePlayers, users } from '../db/schema.js';
import { eq, and } from 'drizzle-orm';
import { isAuthenticated, isAdmin, isVerified, hasAdminAccess } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { generateRandomTeams, generateBalancedTeams } from '../services/teams.js';
import { assignCaptains, repairCaptains } from '../services/captains.js';
import { computeGlobalRating } from '../lib/rating.js';

// --- Schemas ---

const generateTeamsSchema = z.object({
  mode: z.enum(['random', 'balanced']),
});

const swapPlayersSchema = z.object({
  playerIdA: z.number().int(),
  playerIdB: z.number().int(),
});

// --- Router ---

export const teamsRouter = Router();

// POST /api/games/:id/teams - Generate teams (admin only)
teamsRouter.post('/:id/teams', isAdmin, isVerified, validate(generateTeamsSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const { mode } = req.body;

    // Verify game exists
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId));

    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    // Get confirmed players with rating data
    const confirmedPlayers = await db
      .select({
        userId: gamePlayers.userId,
        technique: users.technique,
        stamina: users.stamina,
        positioning: users.positioning,
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'confirmed')
        )
      );

    if (confirmedPlayers.length < 4) {
      return res.status(400).json({ message: 'At least 4 confirmed players required for team generation' });
    }

    let teamAIds: number[];
    let teamBIds: number[];

    if (mode === 'random') {
      const playerIds = confirmedPlayers.map(p => p.userId);
      [teamAIds, teamBIds] = generateRandomTeams(playerIds);
    } else {
      const players = confirmedPlayers.map(p => ({
        id: p.userId,
        technique: p.technique,
        stamina: p.stamina,
        positioning: p.positioning,
      }));
      const [teamA, teamB] = generateBalancedTeams(players);
      teamAIds = teamA.map(p => p.id);
      teamBIds = teamB.map(p => p.id);
    }

    // Clear existing team assignments for this game
    await db
      .update(gamePlayers)
      .set({ team: null })
      .where(eq(gamePlayers.gameId, gameId));

    // Assign team A
    for (const userId of teamAIds) {
      await db
        .update(gamePlayers)
        .set({ team: 'A' })
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.userId, userId)
          )
        );
    }

    // Assign team B
    for (const userId of teamBIds) {
      await db
        .update(gamePlayers)
        .set({ team: 'B' })
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.userId, userId)
          )
        );
    }

    // Teams are named after their captain, so a fresh split draws fresh ones.
    await assignCaptains(db, gameId);

    res.json({ teamA: teamAIds, teamB: teamBIds });
  } catch (error) {
    console.error('Error generating teams:', error);
    res.status(500).json({ message: 'Failed to generate teams' });
  }
});

// POST /api/games/:id/teams/swap - Swap two players between teams (admin only)
teamsRouter.post('/:id/teams/swap', isAdmin, isVerified, validate(swapPlayersSchema), async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    const { playerIdA, playerIdB } = req.body;

    // Verify game exists
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId));

    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    // Get both players' entries
    const [entryA] = await db
      .select()
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, playerIdA)
        )
      );

    const [entryB] = await db
      .select()
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, playerIdB)
        )
      );

    if (!entryA?.team || !entryB?.team) {
      return res.status(400).json({ message: 'Both players must be assigned to a team' });
    }

    // Swap teams
    await db
      .update(gamePlayers)
      .set({ team: entryB.team })
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, playerIdA)
        )
      );

    await db
      .update(gamePlayers)
      .set({ team: entryA.team })
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.userId, playerIdB)
        )
      );

    // A swap can carry a captain to the other side, which would leave one
    // side with two and the other with none. Only the broken side is redrawn.
    await repairCaptains(db, gameId);

    res.json({ success: true });
  } catch (error) {
    console.error('Error swapping players:', error);
    res.status(500).json({ message: 'Failed to swap players' });
  }
});

// GET /api/games/:id/teams - Get current team assignments (authenticated)
teamsRouter.get('/:id/teams', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const gameId = parseInt(req.params.id as string, 10);
    if (isNaN(gameId)) {
      return res.status(400).json({ message: 'Invalid game ID' });
    }

    // Verify game exists
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, gameId));

    if (!game) {
      return res.status(404).json({ message: 'Game not found' });
    }

    const isAdminUser = hasAdminAccess(req.user?.role);

    // Get team A players
    const teamAPlayers = await db
      .select({
        userId: gamePlayers.userId,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        team: gamePlayers.team,
        ...(isAdminUser ? {
          technique: users.technique,
          stamina: users.stamina,
          positioning: users.positioning,
        } : {}),
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.team, 'A')
        )
      );

    // Get team B players
    const teamBPlayers = await db
      .select({
        userId: gamePlayers.userId,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        team: gamePlayers.team,
        ...(isAdminUser ? {
          technique: users.technique,
          stamina: users.stamina,
          positioning: users.positioning,
        } : {}),
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.team, 'B')
        )
      );

    // Normalize response: rename userId→id, attach globalRating for admin, strip rating fields for non-admin
    const normalize = (players: any[]) =>
      players.map(({ userId, technique, stamina, positioning, ...rest }) => ({
        id: userId,
        ...rest,
        ...(isAdminUser ? {
          technique,
          stamina,
          positioning,
          globalRating: computeGlobalRating(technique, stamina, positioning),
        } : {}),
      }));

    res.json({
      teamA: normalize(teamAPlayers),
      teamB: normalize(teamBPlayers),
    });
  } catch (error) {
    console.error('Error getting teams:', error);
    res.status(500).json({ message: 'Failed to get teams' });
  }
});
