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
      if (prop === 'transaction') {
        return async (fn: any) => {
          return fn(new Proxy({}, handler));
        };
      }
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

vi.mock('argon2', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('$argon2id$v=19$m=65536,t=3,p=4$stubhash'),
  },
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

describe('Mock Players Endpoints', () => {
  let mockRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/mock.js');
    mockRouter = mod.mockRouter;
  });

  beforeEach(() => {
    dbCalls = [];
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User> | null) {
    const testApp = express();
    testApp.use(express.json());
    if (user) testApp.use(mockAuth(user));
    testApp.use('/api/admin/mock', mockRouter);
    return testApp;
  }

  // --- POST /player ---

  it('POST /player creates a mock user with admin auth', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 42,
      displayName: 'Diego',
    });
    expect(res.body.email).toMatch(/@demo\.local$/);
  });

  it('POST /player returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });
    expect(res.status).toBe(403);
  });

  it('POST /player returns 401 when unauthenticated', async () => {
    const app = appFor(null);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });
    expect(res.status).toBe(401);
  });

  it('POST /player rejects empty displayName', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '' });
    expect(res.status).toBe(400);
  });

  it('POST /player rejects whitespace-only displayName', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '   ' });
    expect(res.status).toBe(400);
  });

  it('POST /player rejects displayName over 100 chars', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'x'.repeat(101) });
    expect(res.status).toBe(400);
  });

  it('POST /player inserts with emailVerified=true, default ratings, role=player', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });

    const insertCall = dbCalls.find(c => c.method === 'values');
    expect(insertCall).toBeDefined();
    const row = insertCall!.args[0];
    expect(row).toMatchObject({
      displayName: 'Diego',
      emailVerified: true,
      role: 'player',
      technique: 3,
      stamina: 3,
      positioning: 3,
    });
    expect(row.email).toMatch(/^diego-[a-z0-9]{4}@demo\.local$/);
    expect(row.passwordHash).toBeTruthy();
  });

  it('POST /player trims displayName', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '  Diego  ' });

    expect(res.status).toBe(201);
    const insertCall = dbCalls.find(c => c.method === 'values');
    expect(insertCall!.args[0].displayName).toBe('Diego');
  });

  // --- POST /wipe ---

  it('POST /wipe returns 200 with deletion counts for admin', async () => {
    // 10 count queries return one row each with { c: N }; 10 deletes resolve to [].
    mockDbResponses = [
      [{ c: 3 }],  // mvpVotes
      [{ c: 4 }],  // playerGoals
      [{ c: 0 }],  // scoreChangeHistory
      [{ c: 8 }],  // gamePlayers
      [{ c: 2 }],  // games
      [{ c: 1 }],  // verificationTokens
      [{ c: 5 }],  // inviteTokens
      [{ c: 0 }],  // recurringSchedules
      [{ c: 2 }],  // seasons
      [{ c: 6 }],  // users (excluding admin)
      // 10 more empty responses for the deletes:
      [], [], [], [], [], [], [], [], [], [],
    ];

    const app = appFor(adminUser);
    const res = await request(app).post('/api/admin/mock/wipe');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      mvpVotesDeleted: 3,
      playerGoalsDeleted: 4,
      scoreChangesDeleted: 0,
      gamePlayersDeleted: 8,
      gamesDeleted: 2,
      verificationTokensDeleted: 1,
      inviteTokensDeleted: 5,
      schedulesDeleted: 0,
      seasonsDeleted: 2,
      usersDeleted: 6,
    });
  });

  it('POST /wipe returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app).post('/api/admin/mock/wipe');
    expect(res.status).toBe(403);
  });

  it('POST /wipe returns 401 when unauthenticated', async () => {
    const app = appFor(null);
    const res = await request(app).post('/api/admin/mock/wipe');
    expect(res.status).toBe(401);
  });
});
