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

// Mock notifications and SSE (transitive deps)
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

describe('Rankings Routes', () => {
  let rankingsRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/rankings.js');
    rankingsRouter = mod.rankingsRouter;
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
    testApp.use('/api', rankingsRouter);
    return testApp;
  }

  describe('GET /api/rankings', () => {
    it('returns all-time leaderboards with correct structure', async () => {
      mockDbResponses = [
        // gamesPlayed
        [
          { userId: 2, displayName: 'Player User', avatarUrl: null, count: 10 },
          { userId: 3, displayName: 'Player Three', avatarUrl: null, count: 8 },
        ],
        // topScorers
        [
          { userId: 2, displayName: 'Player User', avatarUrl: null, totalGoals: 15 },
          { userId: 3, displayName: 'Player Three', avatarUrl: null, totalGoals: 7 },
        ],
        // mostMvps
        [
          { userId: 2, displayName: 'Player User', avatarUrl: null, mvpCount: 5 },
          { userId: 3, displayName: 'Player Three', avatarUrl: null, mvpCount: 3 },
        ],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/rankings?season=all');

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('gamesPlayed');
      expect(res.body).toHaveProperty('topScorers');
      expect(res.body).toHaveProperty('mostMvps');
      expect(res.body.gamesPlayed).toHaveLength(2);
      expect(res.body.topScorers).toHaveLength(2);
      expect(res.body.mostMvps).toHaveLength(2);
    });

    it('returns season-filtered leaderboards when season ID provided', async () => {
      mockDbResponses = [
        // season lookup
        [{ id: 1, name: 'Season 1', startDate: '2026-01-01T00:00:00Z', endDate: '2026-06-01T00:00:00Z' }],
        // gamesPlayed (season-filtered)
        [{ userId: 2, displayName: 'Player User', avatarUrl: null, count: 5 }],
        // topScorers (season-filtered)
        [{ userId: 2, displayName: 'Player User', avatarUrl: null, totalGoals: 8 }],
        // mostMvps (season-filtered)
        [{ userId: 2, displayName: 'Player User', avatarUrl: null, mvpCount: 2 }],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/rankings?season=1');

      expect(res.status).toBe(200);
      expect(res.body.gamesPlayed).toHaveLength(1);
    });
  });

  describe('GET /api/seasons', () => {
    it('returns all seasons ordered by startDate desc', async () => {
      mockDbResponses = [
        [
          { id: 2, name: 'Season 2', startDate: '2026-06-01T00:00:00Z', endDate: null, createdBy: 1 },
          { id: 1, name: 'Season 1', startDate: '2026-01-01T00:00:00Z', endDate: '2026-06-01T00:00:00Z', createdBy: 1 },
        ],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/seasons');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].name).toBe('Season 2');
    });
  });

  describe('POST /api/seasons', () => {
    it('creates a new season and auto-closes previous active season', async () => {
      mockDbResponses = [
        // find active season (endDate IS NULL)
        [{ id: 1, name: 'Season 1', startDate: '2026-01-01T00:00:00Z', endDate: null }],
        // update previous season's endDate
        [{ id: 1, endDate: '2026-06-01T00:00:00Z' }],
        // insert new season
        [{ id: 2, name: 'Season 2', startDate: '2026-06-01T00:00:00Z', endDate: null, createdBy: 1 }],
      ];

      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/seasons')
        .send({ name: 'Season 2', startDate: '2026-06-01T00:00:00Z' });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe('Season 2');
    });

    it('rejects non-admin with 403', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/seasons')
        .send({ name: 'Season 2', startDate: '2026-06-01T00:00:00Z' });

      expect(res.status).toBe(403);
    });

    it('validates required fields', async () => {
      const app = appFor(adminUser);
      const res = await request(app).post('/api/seasons').send({});

      expect(res.status).toBe(400);
    });
  });
});
