import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

// Track calls for assertion
let dbCalls: { method: string; args: any[] }[] = [];

// Mock the db module
let mockDbResponses: any[][] = [];
let responseIndex = 0;

vi.mock('../db/index.js', () => {
  const handler: ProxyHandler<any> = {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      return (...args: any[]) => {
        dbCalls.push({ method: String(prop), args });
        const innerHandler: ProxyHandler<any> = {
          get(_t, innerProp) {
            if (innerProp === 'then') {
              const data = mockDbResponses[responseIndex] ?? [];
              responseIndex++;
              return (resolve: any) => resolve(data);
            }
            return (...innerArgs: any[]) => {
              dbCalls.push({ method: String(innerProp), args: innerArgs });
              return new Proxy({}, innerHandler);
            };
          },
        };
        return new Proxy({}, innerHandler);
      };
    },
  };

  return {
    db: new Proxy({}, handler),
  };
});

// Mock notifications (not needed for stats but roster imports it)
vi.mock('../services/notifications.js', () => ({
  notifyNewGame: vi.fn().mockResolvedValue(undefined),
  debounceNotification: vi.fn(),
  notifyThresholdReached: vi.fn().mockResolvedValue(undefined),
  notifyThresholdDropped: vi.fn().mockResolvedValue(undefined),
  notifyWaitlistPromotion: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../services/sse.js', () => ({
  broadcastRosterUpdate: vi.fn(),
  sseHandler: vi.fn(),
}));

function mockAuth(user: Partial<Express.User>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.user = user as Express.User;
    (req as any).isAuthenticated = () => true;
    next();
  };
}

const adminUser: Partial<Express.User> = {
  id: 1, email: 'admin@test.com', displayName: 'Admin User',
  role: 'admin', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

const playerUser: Partial<Express.User> = {
  id: 2, email: 'player@test.com', displayName: 'Player User',
  role: 'player', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

const player3User: Partial<Express.User> = {
  id: 3, email: 'player3@test.com', displayName: 'Player Three',
  role: 'player', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

describe('Stats Routes', () => {
  let statsRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/stats.js');
    statsRouter = mod.statsRouter;
  });

  beforeEach(() => {
    dbCalls = [];
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User>) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/games', statsRouter);
    return testApp;
  }

  describe('POST /api/games/:id/score', () => {
    it('sets score and auto-computes result W when home > away', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'upcoming', date: pastDate, scoreHome: null, scoreAway: null, result: null }],
        // auto-transition update (game is past-dated and upcoming) - include all fields
        [{ id: 1, status: 'completed', date: pastDate, scoreHome: null, scoreAway: null, result: null }],
        // attendee check
        [{ id: 10, gameId: 1, userId: 2, status: 'confirmed' }],
        // update game with score (no history insert since scoreHome was null)
        [{ id: 1, scoreHome: 3, scoreAway: 1, result: 'W', status: 'completed' }],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/score')
        .send({ scoreHome: 3, scoreAway: 1 });

      expect(res.status).toBe(200);
      expect(res.body.scoreHome).toBe(3);
      expect(res.body.scoreAway).toBe(1);
      expect(res.body.result).toBe('W');
    });

    it('logs change history when score already existed', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select - has existing score
        [{ id: 1, status: 'completed', date: pastDate, scoreHome: 2, scoreAway: 0, result: 'W' }],
        // attendee check
        [{ id: 10, gameId: 1, userId: 2, status: 'confirmed' }],
        // insert change history
        [{ id: 1 }],
        // update game
        [{ id: 1, scoreHome: 2, scoreAway: 2, result: 'D', status: 'completed' }],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/score')
        .send({ scoreHome: 2, scoreAway: 2 });

      expect(res.status).toBe(200);
      expect(res.body.result).toBe('D');
      // Verify a change history insert was called
      const insertCalls = dbCalls.filter(c => c.method === 'insert');
      expect(insertCalls.length).toBeGreaterThanOrEqual(1);
    });

    it('rejects non-attendee with 403', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate, scoreHome: null, scoreAway: null }],
        // attendee check - empty means not an attendee
        [],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/score')
        .send({ scoreHome: 1, scoreAway: 0 });

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/games/:id/goals', () => {
    it('upserts own goals as attendee', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate }],
        // attendee check
        [{ id: 10, gameId: 1, userId: 2, status: 'confirmed' }],
        // upsert (insert or update)
        [{ id: 1, gameId: 1, userId: 2, goals: 2 }],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/goals')
        .send({ goals: 2 });

      expect(res.status).toBe(200);
      expect(res.body.goals).toBe(2);
    });
  });

  describe('PUT /api/games/:id/goals/:userId', () => {
    it('allows admin to edit another player goals', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate }],
        // target user attendee check
        [{ id: 10, gameId: 1, userId: 2, status: 'confirmed' }],
        // upsert goals
        [{ id: 1, gameId: 1, userId: 2, goals: 5 }],
        // insert change history
        [{ id: 1 }],
      ];

      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/games/1/goals/2')
        .send({ goals: 5 });

      expect(res.status).toBe(200);
      expect(res.body.goals).toBe(5);
    });

    it('rejects non-admin with 403', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .put('/api/games/1/goals/3')
        .send({ goals: 5 });

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/games/:id/mvp-vote', () => {
    it('rejects self-vote with 400', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate }],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/mvp-vote')
        .send({ voteeId: 2 }); // same as playerUser.id

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('yourself');
    });

    it('creates a valid MVP vote', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate }],
        // attendees list
        [{ userId: 2 }, { userId: 3 }],
        // insert vote
        [{ id: 1, gameId: 1, voterId: 2, voteeId: 3 }],
      ];

      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games/1/mvp-vote')
        .send({ voteeId: 3 });

      expect(res.status).toBe(201);
      expect(res.body.voteeId).toBe(3);
    });
  });

  describe('GET /api/games/:id/stats', () => {
    it('returns full game stats with MVP tally including ties', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockDbResponses = [
        // game select
        [{ id: 1, status: 'completed', date: pastDate, scoreHome: 3, scoreAway: 1, result: 'W' }],
        // player goals
        [
          { userId: 2, displayName: 'Player User', avatarUrl: null, goals: 2 },
          { userId: 3, displayName: 'Player Three', avatarUrl: null, goals: 1 },
        ],
        // mvp votes
        [
          { voterId: 2, voterName: 'Player User', voteeId: 3, voteeName: 'Player Three' },
          { voterId: 3, voterName: 'Player Three', voteeId: 2, voteeName: 'Player User' },
        ],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games/1/stats');

      expect(res.status).toBe(200);
      expect(res.body.score).toBeDefined();
      expect(res.body.score.scoreHome).toBe(3);
      expect(res.body.playerGoals).toHaveLength(2);
      expect(res.body.mvpVotes).toHaveLength(2);
      // Both players have 1 vote each - tie
      expect(res.body.mvpWinners).toHaveLength(2);
    });
  });

  describe('GET /api/games/:id/score-history', () => {
    it('returns change history for a game', async () => {
      mockDbResponses = [
        [
          { id: 1, fieldChanged: 'score', oldValue: '2-0', newValue: '2-2', changedBy: 1, displayName: 'Admin User', createdAt: '2026-01-01T00:00:00Z' },
        ],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games/1/score-history');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body[0].fieldChanged).toBe('score');
    });
  });
});
