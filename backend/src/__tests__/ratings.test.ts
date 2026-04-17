import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

// Track DB calls
let dbCalls: { method: string; args: any[] }[] = [];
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

// Mock notifications
vi.mock('../services/notifications.js', () => ({
  notifyNewGame: vi.fn().mockResolvedValue(undefined),
  debounceNotification: vi.fn(),
  notifyThresholdReached: vi.fn(),
  notifyThresholdDropped: vi.fn(),
  notifyWaitlistPromotion: vi.fn(),
}));

// Mock SSE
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

describe('Rating Management Endpoints', () => {
  let adminRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/admin.js');
    adminRouter = mod.adminRouter;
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
    testApp.use('/api/admin', adminRouter);
    return testApp;
  }

  it('GET /api/admin/ratings returns all users with sub-ratings and globalRating (admin-only)', async () => {
    mockDbResponses = [
      [
        { id: 1, displayName: 'Alice', avatarUrl: null, technique: 5, stamina: 4, positioning: 3 },
        { id: 2, displayName: 'Bob', avatarUrl: null, technique: 2, stamina: 2, positioning: 2 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app).get('/api/admin/ratings');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
    expect(res.body[0]).toMatchObject({
      id: 1, technique: 5, stamina: 4, positioning: 3, globalRating: 4.00,
    });
    expect(res.body[1].globalRating).toBe(2.00);
  });

  it('GET /api/admin/ratings returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app).get('/api/admin/ratings');
    expect(res.status).toBe(403);
  });

  it('PUT /api/admin/ratings/:userId updates a single sub-rating and returns globalRating', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, technique: 5, stamina: 2, positioning: 2 }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 2, technique: 5, stamina: 2, positioning: 2, globalRating: 3.00,
    });
  });

  it('PUT /api/admin/ratings/:userId accepts multiple fields in one request', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, technique: 4, stamina: 4, positioning: 4 }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 4, stamina: 4, positioning: 4 });

    expect(res.status).toBe(200);
    expect(res.body.globalRating).toBe(4.00);
  });

  it('PUT /api/admin/ratings/:userId rounds globalRating to 2 decimals for non-terminating averages', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, technique: 5, stamina: 4, positioning: 4 }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 5 });

    expect(res.status).toBe(200);
    // (5 + 4 + 4) / 3 = 4.333... → 4.33 after rounding
    expect(res.body.globalRating).toBe(4.33);
  });

  it('PUT /api/admin/ratings/:userId rejects values outside 1-5', async () => {
    const app = appFor(adminUser);

    const tooHigh = await request(app).put('/api/admin/ratings/2').send({ technique: 6 });
    expect(tooHigh.status).toBe(400);

    const tooLow = await request(app).put('/api/admin/ratings/2').send({ stamina: 0 });
    expect(tooLow.status).toBe(400);

    const notInt = await request(app).put('/api/admin/ratings/2').send({ positioning: 3.5 });
    expect(notInt.status).toBe(400);
  });

  it('PUT /api/admin/ratings/:userId rejects empty body', async () => {
    const app = appFor(adminUser);
    const res = await request(app).put('/api/admin/ratings/2').send({});
    expect(res.status).toBe(400);
  });

  it('PUT /api/admin/ratings/:userId returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 3 });
    expect(res.status).toBe(403);
  });

  it('PUT /api/admin/ratings/:userId returns 404 when user does not exist', async () => {
    mockDbResponses = [[]]; // update returning nothing

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/999')
      .send({ technique: 3 });

    expect(res.status).toBe(404);
  });
});

describe('Rating Stripping Security', () => {
  let gamesRouter: any;
  let rosterRouter: any;
  let teamsRouter: any;

  beforeAll(async () => {
    const gamesMod = await import('../routes/games.js');
    gamesRouter = gamesMod.gamesRouter;
    const rosterMod = await import('../routes/roster.js');
    rosterRouter = rosterMod.rosterRouter;
    const teamsMod = await import('../routes/teams.js');
    teamsRouter = teamsMod.teamsRouter;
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
    testApp.use('/api/games', rosterRouter);
    testApp.use('/api/games', teamsRouter);
    return testApp;
  }

  it('GET /api/games/:id does NOT include any rating fields in confirmedPlayers for non-admin', async () => {
    const gameData = {
      id: 1, createdBy: 1, date: new Date(Date.now() + 86400000).toISOString(),
      location: 'Field', format: '5v5', category: 'training',
      maxPlayers: 12, status: 'upcoming', scoreHome: null, scoreAway: null,
      result: null, captainHomeId: null, captainAwayId: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };

    mockDbResponses = [
      [gameData],
      [{ confirmedCount: 2 }],
      [{ waitlistCount: 0 }],
      [
        { id: 10, displayName: 'Alice', avatarUrl: null, bringingBall: false, joinedAt: '2026-01-01' },
        { id: 11, displayName: 'Bob', avatarUrl: null, bringingBall: true, joinedAt: '2026-01-02' },
      ],
      [],
      [],
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1');

    expect(res.status).toBe(200);
    for (const player of res.body.confirmedPlayers) {
      expect(player).not.toHaveProperty('technique');
      expect(player).not.toHaveProperty('stamina');
      expect(player).not.toHaveProperty('positioning');
      expect(player).not.toHaveProperty('globalRating');
      expect(player).not.toHaveProperty('tier');
    }
  });

  it('GET /api/games/:id/teams strips all rating fields for non-admin', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }],
      [
        { userId: 10, displayName: 'Alice', avatarUrl: null, team: 'A', technique: 5, stamina: 4, positioning: 3 },
        { userId: 11, displayName: 'Bob', avatarUrl: null, team: 'A', technique: 2, stamina: 2, positioning: 2 },
      ],
      [
        { userId: 12, displayName: 'Carol', avatarUrl: null, team: 'B', technique: 3, stamina: 3, positioning: 3 },
      ],
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    for (const player of [...res.body.teamA, ...res.body.teamB]) {
      expect(player).not.toHaveProperty('technique');
      expect(player).not.toHaveProperty('stamina');
      expect(player).not.toHaveProperty('positioning');
      expect(player).not.toHaveProperty('globalRating');
    }
  });

  it('GET /api/games/:id/teams includes all rating fields for admin', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }],
      [
        { userId: 10, displayName: 'Alice', avatarUrl: null, team: 'A', technique: 5, stamina: 4, positioning: 3 },
      ],
      [
        { userId: 12, displayName: 'Carol', avatarUrl: null, team: 'B', technique: 3, stamina: 3, positioning: 3 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    expect(res.body.teamA[0]).toMatchObject({
      technique: 5, stamina: 4, positioning: 3, globalRating: 4.00,
    });
    expect(res.body.teamB[0]).toMatchObject({
      technique: 3, stamina: 3, positioning: 3, globalRating: 3.00,
    });
  });
});
