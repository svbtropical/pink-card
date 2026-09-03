import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

let mockDbResponses: any[][] = [];
let responseIndex = 0;

vi.mock('../db/index.js', () => {
  const handler: ProxyHandler<any> = {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      return () => {
        const innerHandler: ProxyHandler<any> = {
          get(_t, innerProp) {
            if (innerProp === 'then') {
              const data = mockDbResponses[responseIndex] ?? [];
              responseIndex++;
              return (resolve: any) => resolve(data);
            }
            return () => new Proxy({}, innerHandler);
          },
        };
        return new Proxy({}, innerHandler);
      };
    },
  };
  return { db: new Proxy({}, handler) };
});

function mockAuth(user: Partial<Express.User> | null) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (user) {
      req.user = user as Express.User;
      (req as any).isAuthenticated = () => true;
    } else {
      (req as any).isAuthenticated = () => false;
    }
    next();
  };
}

const playerUser: Partial<Express.User> = {
  id: 2, email: 'player@test.com', displayName: 'Player', role: 'player',
  emailVerified: true, passwordHash: null, googleId: null, avatarUrl: null,
  createdAt: new Date().toISOString(),
};

describe('Players routes', () => {
  let playersRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/players.js');
    playersRouter = mod.playersRouter;
  });

  beforeEach(() => {
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User> | null) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/players', playersRouter);
    return testApp;
  }

  describe('GET /api/players', () => {
    it('returns the roster to any verified player', async () => {
      mockDbResponses = [[
        { id: 1, displayName: 'Ana', avatarUrl: null },
        { id: 2, displayName: 'Bea', avatarUrl: null },
      ]];

      const res = await request(appFor(playerUser)).get('/api/players');

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0]).toEqual({ id: 1, displayName: 'Ana', avatarUrl: null });
    });

    it('never exposes ratings or email', async () => {
      mockDbResponses = [[{ id: 1, displayName: 'Ana', avatarUrl: null }]];

      const res = await request(appFor(playerUser)).get('/api/players');

      expect(res.body[0]).not.toHaveProperty('technique');
      expect(res.body[0]).not.toHaveProperty('email');
    });

    it('returns 401 when unauthenticated', async () => {
      const res = await request(appFor(null)).get('/api/players');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/players/:id/stats', () => {
    it('returns 400 for a non-numeric id', async () => {
      const res = await request(appFor(playerUser)).get('/api/players/abc/stats');
      expect(res.status).toBe(400);
    });

    it('returns 400 for a non-numeric season', async () => {
      const res = await request(appFor(playerUser)).get('/api/players/1/stats?season=xyz');
      expect(res.status).toBe(400);
    });

    it('returns 401 when unauthenticated', async () => {
      const res = await request(appFor(null)).get('/api/players/1/stats');
      expect(res.status).toBe(401);
    });
  });
});
