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

// Mock notifications to prevent import errors
vi.mock('../services/notifications.js', () => ({
  notifyNewGame: vi.fn().mockResolvedValue(undefined),
  debounceNotification: vi.fn(),
  notifyThresholdReached: vi.fn(),
  notifyThresholdDropped: vi.fn(),
  notifyWaitlistPromotion: vi.fn(),
}));

// Mock SSE to prevent import errors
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

const ownerUser: Partial<Express.User> = {
  id: 3, email: 'owner@test.com', displayName: 'Owner User',
  role: 'owner', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

describe('Team Generation Algorithms', () => {
  let generateRandomTeams: any;
  let generateBalancedTeams: any;

  beforeAll(async () => {
    const mod = await import('../services/teams.js');
    generateRandomTeams = mod.generateRandomTeams;
    generateBalancedTeams = mod.generateBalancedTeams;
  });

  it('splits N players into two groups (ceil(N/2) and floor(N/2))', () => {
    const playerIds = [1, 2, 3, 4, 5, 6, 7];
    const [teamA, teamB] = generateRandomTeams(playerIds);
    expect(teamA.length).toBe(4); // ceil(7/2)
    expect(teamB.length).toBe(3); // floor(7/2)
    // All players accounted for
    expect([...teamA, ...teamB].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('produces different results on repeated calls (randomized)', () => {
    const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const results = new Set<string>();
    // Run 20 times and check that at least 2 different orderings occur
    for (let i = 0; i < 20; i++) {
      const [teamA] = generateRandomTeams(playerIds);
      results.add(JSON.stringify(teamA));
    }
    expect(results.size).toBeGreaterThan(1);
  });

  it('produces balanced teams with similar globalRating (diff < 0.5)', () => {
    const players = [
      { id: 1, technique: 5, stamina: 5, positioning: 5 }, // global 5.00
      { id: 2, technique: 5, stamina: 5, positioning: 5 }, // global 5.00
      { id: 3, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
      { id: 4, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
      { id: 5, technique: 1, stamina: 1, positioning: 1 }, // global 1.00
      { id: 6, technique: 1, stamina: 1, positioning: 1 }, // global 1.00
    ];
    const [teamA, teamB] = generateBalancedTeams(players);

    const allIds = [...teamA.map((p: any) => p.id), ...teamB.map((p: any) => p.id)].sort();
    expect(allIds).toEqual([1, 2, 3, 4, 5, 6]);

    const globalOf = (p: any) => (p.technique + p.stamina + p.positioning) / 3;
    const meanA = teamA.reduce((s: number, p: any) => s + globalOf(p), 0) / teamA.length;
    const meanB = teamB.reduce((s: number, p: any) => s + globalOf(p), 0) / teamB.length;
    expect(Math.abs(meanA - meanB)).toBeLessThan(0.5);
  });

  it('handles odd player counts (uneven split)', () => {
    const players = [
      { id: 1, technique: 5, stamina: 5, positioning: 5 },
      { id: 2, technique: 3, stamina: 3, positioning: 3 },
      { id: 3, technique: 3, stamina: 3, positioning: 3 },
      { id: 4, technique: 1, stamina: 1, positioning: 1 },
      { id: 5, technique: 1, stamina: 1, positioning: 1 },
    ];
    const [teamA, teamB] = generateBalancedTeams(players);
    expect(teamA.length).toBe(3);
    expect(teamB.length).toBe(2);
    expect([...teamA.map((p: any) => p.id), ...teamB.map((p: any) => p.id)].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('treats players with same globalRating but different sub-ratings interchangeably', () => {
    // Both players have global 3.00 but decomposed differently
    const players = [
      { id: 1, technique: 5, stamina: 2, positioning: 2 }, // global 3.00
      { id: 2, technique: 2, stamina: 5, positioning: 2 }, // global 3.00
      { id: 3, technique: 2, stamina: 2, positioning: 5 }, // global 3.00
      { id: 4, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
    ];
    const [teamA, teamB] = generateBalancedTeams(players);
    expect(teamA.length).toBe(2);
    expect(teamB.length).toBe(2);

    const globalOf = (p: any) => (p.technique + p.stamina + p.positioning) / 3;
    const sumA = teamA.reduce((s: number, p: any) => s + globalOf(p), 0);
    const sumB = teamB.reduce((s: number, p: any) => s + globalOf(p), 0);
    expect(sumA).toBe(sumB); // both teams sum to 6.00 (= 2 × 3.00)
  });
});

describe('Team Generation Endpoints', () => {
  let teamsRouter: any;
  let gamesRouter: any;
  let rosterRouter: any;

  beforeAll(async () => {
    const teamsMod = await import('../routes/teams.js');
    teamsRouter = teamsMod.teamsRouter;
    const gamesMod = await import('../routes/games.js');
    gamesRouter = gamesMod.gamesRouter;
    const rosterMod = await import('../routes/roster.js');
    rosterRouter = rosterMod.rosterRouter;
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

  it('POST /api/games/:id/teams with mode=random assigns team A/B', async () => {
    // Mock: game exists, 4 confirmed players with user data
    mockDbResponses = [
      [{ id: 1, status: 'upcoming', format: '5v5', maxPlayers: 12 }], // game
      [ // confirmed players joined with user rating data
        { userId: 10, technique: 2, stamina: 2, positioning: 2 },
        { userId: 11, technique: 2, stamina: 2, positioning: 2 },
        { userId: 12, technique: 2, stamina: 2, positioning: 2 },
        { userId: 13, technique: 2, stamina: 2, positioning: 2 },
      ],
      [], // clear existing teams (update)
      [], [], [], [], // set team for each player (4 updates)
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/games/1/teams')
      .send({ mode: 'random' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('teamA');
    expect(res.body).toHaveProperty('teamB');
    expect(res.body.teamA.length + res.body.teamB.length).toBe(4);
  });

  it('POST /api/games/:id/teams with mode=balanced assigns team A/B using globalRating', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming', format: '5v5', maxPlayers: 12 }], // game
      [
        { userId: 10, technique: 5, stamina: 5, positioning: 5 },
        { userId: 11, technique: 5, stamina: 5, positioning: 5 },
        { userId: 12, technique: 1, stamina: 1, positioning: 1 },
        { userId: 13, technique: 1, stamina: 1, positioning: 1 },
      ],
      [], // clear existing teams
      [], [], [], [], // set team for each player
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/games/1/teams')
      .send({ mode: 'balanced' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('teamA');
    expect(res.body).toHaveProperty('teamB');
  });

  it('POST /api/games/:id/teams returns 400 when fewer than 4 confirmed players', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming', format: '5v5', maxPlayers: 12 }],
      [
        { userId: 10, technique: 2, stamina: 2, positioning: 2 },
        { userId: 11, technique: 2, stamina: 2, positioning: 2 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/games/1/teams')
      .send({ mode: 'random' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/at least 4/i);
  });

  it('POST /api/games/:id/teams/swap swaps two players between teams', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }], // game
      [{ userId: 10, team: 'A', gameId: 1 }], // player A entry
      [{ userId: 11, team: 'B', gameId: 1 }], // player B entry
      [], // update player A to B
      [], // update player B to A
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/games/1/teams/swap')
      .send({ playerIdA: 10, playerIdB: 11 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('non-admin gets 403 on team generation endpoint', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .post('/api/games/1/teams')
      .send({ mode: 'random' });

    expect(res.status).toBe(403);
  });

  it('GET /api/games/:id/teams exposes ratings to owner users', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming', format: '5v5', maxPlayers: 12 }], // game
      [{ userId: 10, displayName: 'A1', avatarUrl: null, team: 'A', technique: 4, stamina: 3, positioning: 2 }],
      [{ userId: 11, displayName: 'B1', avatarUrl: null, team: 'B', technique: 1, stamina: 1, positioning: 1 }],
    ];

    const res = await request(appFor(ownerUser)).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    expect(res.body.teamA[0].technique).toBe(4);
    expect(res.body.teamA[0].globalRating).toBeDefined();
  });

  it('GET /api/games/:id/teams hides ratings from player users', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming', format: '5v5', maxPlayers: 12 }], // game
      [{ userId: 10, displayName: 'A1', avatarUrl: null, team: 'A', technique: 4, stamina: 3, positioning: 2 }],
      [{ userId: 11, displayName: 'B1', avatarUrl: null, team: 'B', technique: 1, stamina: 1, positioning: 1 }],
    ];

    const res = await request(appFor(playerUser)).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    expect(res.body.teamA[0].technique).toBeUndefined();
    expect(res.body.teamA[0].globalRating).toBeUndefined();
  });

  it('non-admin gets 403 on swap endpoint', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .post('/api/games/1/teams/swap')
      .send({ playerIdA: 10, playerIdB: 11 });

    expect(res.status).toBe(403);
  });
});
