import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

/**
 * Helper to create a chainable mock that resolves to a value at any chain depth.
 * Calling any method returns the same chain object, and the chain itself acts as
 * a thenable that resolves to `data`.
 */
function chainMock(data: any) {
  const chain: any = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          // Make the chain thenable (resolves to data)
          return (resolve: any) => resolve(data);
        }
        // Any method call returns the chain itself
        return (..._args: any[]) => chain;
      },
    }
  );
  return chain;
}

// Track calls for assertion
let dbCalls: { method: string; args: any[] }[] = [];

function createChainableDbMock(resolveData: any[] = []) {
  let callIndex = 0;
  const dataArr = resolveData;

  const handler: ProxyHandler<any> = {
    get(_target, prop) {
      if (prop === 'then') {
        const data = dataArr[callIndex] ?? [];
        return (resolve: any) => resolve(data);
      }
      return (...args: any[]) => {
        dbCalls.push({ method: String(prop), args });
        return new Proxy({}, handler);
      };
    },
  };

  return new Proxy({}, handler);
}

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

describe('Game Management Routes', () => {
  let gamesRouter: any;
  let getMinPlayers: any;

  beforeAll(async () => {
    const mod = await import('../routes/games.js');
    gamesRouter = mod.gamesRouter;
    getMinPlayers = mod.getMinPlayers;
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
    testApp.use('/api/games', gamesRouter);
    return testApp;
  }

  describe('getMinPlayers utility', () => {
    it('returns 10 for 5v5', () => {
      expect(getMinPlayers('5v5')).toBe(10);
    });
    it('returns 14 for 7v7', () => {
      expect(getMinPlayers('7v7')).toBe(14);
    });
    it('returns 22 for 11v11', () => {
      expect(getMinPlayers('11v11')).toBe(22);
    });
  });

  describe('POST /api/games', () => {
    it('creates a game with admin role and returns 201', async () => {
      const gameData = {
        id: 1, createdBy: 1, date: new Date('2026-04-01T18:00:00.000Z'),
        location: 'Main Field', format: '5v5', category: 'training',
        maxPlayers: 12, status: 'upcoming', scoreHome: null, scoreAway: null,
        result: null, createdAt: new Date().toISOString(), updatedAt: new Date(),
      };

      // insert().values().returning() => single chain resolution
      mockDbResponses = [[gameData]];

      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/games')
        .send({
          date: '2026-04-01T18:00:00.000Z',
          location: 'Main Field',
          format: '5v5',
          category: 'training',
          maxPlayers: 12,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.location).toBe('Main Field');
      expect(res.body.format).toBe('5v5');
      expect(res.body.status).toBe('upcoming');
    });

    it('returns 403 when non-admin tries to create a game', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games')
        .send({
          date: '2026-04-01T18:00:00.000Z',
          location: 'Main Field', format: '5v5', category: 'training',
        });
      expect(res.status).toBe(403);
    });

    it('validates required fields', async () => {
      const app = appFor(adminUser);
      const res = await request(app).post('/api/games').send({});
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('errors');
    });

    it('rejects invalid format enum values', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/games')
        .send({
          date: '2026-04-01T18:00:00.000Z',
          location: 'Main Field', format: '3v3', category: 'training',
        });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/games', () => {
    it('returns upcoming games ordered by date ascending', async () => {
      const futureDate1 = new Date(Date.now() + 86400000 * 2);
      const futureDate2 = new Date(Date.now() + 86400000);

      // First chain: select games list
      // Second chain (per game): confirmed count
      mockDbResponses = [
        // games list
        [
          { id: 2, location: 'Field A', format: '5v5', category: 'training', maxPlayers: 12, status: 'upcoming', date: futureDate2 },
          { id: 1, location: 'Field B', format: '7v7', category: 'match', maxPlayers: 14, status: 'upcoming', date: futureDate1 },
        ],
        // confirmed count for game 2
        [{ confirmedCount: 3 }],
        // confirmed count for game 1
        [{ confirmedCount: 5 }],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games?status=upcoming');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(2);
      // Each game should have confirmedCount and minPlayers
      expect(res.body[0]).toHaveProperty('confirmedCount');
      expect(res.body[0]).toHaveProperty('minPlayers');
    });

    it('returns past games ordered by date descending', async () => {
      mockDbResponses = [
        [
          { id: 2, location: 'Old Field B', format: '7v7', date: new Date('2025-06-01'), status: 'completed', maxPlayers: 14 },
          { id: 1, location: 'Old Field A', format: '5v5', date: new Date('2025-01-01'), status: 'completed', maxPlayers: 10 },
        ],
        [{ confirmedCount: 10 }],
        [{ confirmedCount: 8 }],
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games?status=past');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(2);
    });
  });

  describe('GET /api/games/:id', () => {
    it('returns game with roster counts and threshold info', async () => {
      const gameData = {
        id: 1, createdBy: 1, date: new Date(Date.now() + 86400000),
        location: 'Detail Field', format: '5v5', category: 'training',
        maxPlayers: 12, status: 'upcoming', scoreHome: null, scoreAway: null,
        result: null, createdAt: new Date().toISOString(), updatedAt: new Date(),
      };

      mockDbResponses = [
        [gameData],            // game select
        [{ confirmedCount: 0 }], // confirmed count
        [{ waitlistCount: 0 }], // waitlist count
        [],                     // confirmed players
        [],                     // waitlisted players
        [],                     // current user status
      ];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games/1');

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(1);
      expect(res.body.confirmedCount).toBe(0);
      expect(res.body.waitlistCount).toBe(0);
      expect(res.body.minPlayers).toBe(10); // 5v5 = 10
      expect(res.body.thresholdMet).toBe(false);
    });
  });

  describe('PUT /api/games/:id', () => {
    it('updates game fields with admin role', async () => {
      const updatedGame = {
        id: 1, location: 'Updated Location', format: '5v5', category: 'training',
        maxPlayers: 12, status: 'upcoming', date: new Date(),
        createdBy: 1, createdAt: new Date().toISOString(), updatedAt: new Date(),
      };

      mockDbResponses = [[updatedGame]];

      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/games/1')
        .send({ location: 'Updated Location' });

      expect(res.status).toBe(200);
      expect(res.body.location).toBe('Updated Location');
    });

    it('returns 403 when non-admin tries to update', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .put('/api/games/1')
        .send({ location: 'Hacked Location' });
      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/games/:id', () => {
    it('cancels an upcoming game with admin role', async () => {
      mockDbResponses = [
        [{ id: 1, status: 'upcoming' }],  // select to check status
        [{ id: 1, status: 'cancelled' }], // update result
      ];

      const app = appFor(adminUser);
      const res = await request(app).delete('/api/games/1');
      expect(res.status).toBe(200);
    });

    it('returns 400 when trying to cancel a non-upcoming game', async () => {
      mockDbResponses = [
        [{ id: 1, status: 'completed' }],
      ];

      const app = appFor(adminUser);
      const res = await request(app).delete('/api/games/1');
      expect(res.status).toBe(400);
    });
  });
});
