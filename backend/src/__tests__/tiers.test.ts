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

describe('Tier Management Endpoints', () => {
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

  it('GET /api/admin/tiers returns all users with tier data (admin-only)', async () => {
    mockDbResponses = [
      [
        { id: 1, displayName: 'Alice', avatarUrl: null, tier: 3 },
        { id: 2, displayName: 'Bob', avatarUrl: null, tier: 2 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app).get('/api/admin/tiers');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
    expect(res.body[0]).toHaveProperty('tier');
  });

  it('PUT /api/admin/tiers/:userId sets tier for a user (validates 1-3)', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, tier: 3 }], // update returning
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/tiers/2')
      .send({ tier: 3 });

    expect(res.status).toBe(200);
    expect(res.body.tier).toBe(3);
  });

  it('PUT /api/admin/tiers/:userId rejects invalid tier values', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/tiers/2')
      .send({ tier: 5 });

    expect(res.status).toBe(400);
  });

  it('non-admin gets 403 on GET /api/admin/tiers', async () => {
    const app = appFor(playerUser);
    const res = await request(app).get('/api/admin/tiers');
    expect(res.status).toBe(403);
  });

  it('non-admin gets 403 on PUT /api/admin/tiers/:userId', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .put('/api/admin/tiers/2')
      .send({ tier: 1 });
    expect(res.status).toBe(403);
  });
});

describe('Tier Stripping Security', () => {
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

  it('GET /api/games/:id does NOT include tier field in confirmedPlayers for non-admin', async () => {
    const gameData = {
      id: 1, createdBy: 1, date: new Date(Date.now() + 86400000).toISOString(),
      location: 'Field', format: '5v5', category: 'training',
      maxPlayers: 12, status: 'upcoming', scoreHome: null, scoreAway: null,
      result: null, captainHomeId: null, captainAwayId: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };

    mockDbResponses = [
      [gameData],              // game select
      [{ confirmedCount: 2 }], // confirmed count
      [{ waitlistCount: 0 }],  // waitlist count
      [                        // confirmed players -- DB returns these fields
        { id: 10, displayName: 'Alice', avatarUrl: null, bringingBall: false, joinedAt: '2026-01-01' },
        { id: 11, displayName: 'Bob', avatarUrl: null, bringingBall: true, joinedAt: '2026-01-02' },
      ],
      [],                      // waitlisted players
      [],                      // current user status
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1');

    expect(res.status).toBe(200);
    // Tier must NOT appear in player objects for non-admin
    for (const player of res.body.confirmedPlayers) {
      expect(player).not.toHaveProperty('tier');
    }
  });

  it('GET /api/games/:id/teams strips tier for non-admin', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }], // game
      [ // team A players
        { userId: 10, displayName: 'Alice', avatarUrl: null, team: 'A', tier: 3 },
        { userId: 11, displayName: 'Bob', avatarUrl: null, team: 'A', tier: 2 },
      ],
      [ // team B players
        { userId: 12, displayName: 'Carol', avatarUrl: null, team: 'B', tier: 1 },
      ],
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    // Tier must NOT appear for non-admin
    for (const player of [...res.body.teamA, ...res.body.teamB]) {
      expect(player).not.toHaveProperty('tier');
    }
  });
});
