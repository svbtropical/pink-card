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
  return { db: new Proxy({}, handler) };
});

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

const base = {
  emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

const ownerUser: Partial<Express.User> = { id: 1, email: 'owner@test.com', displayName: 'Owner', role: 'owner', ...base };
const adminUser: Partial<Express.User> = { id: 2, email: 'admin@test.com', displayName: 'Admin', role: 'admin', ...base };

describe('Owner-only admin management', () => {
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

  describe('POST /api/admin/promote/:userId', () => {
    it('returns 403 for admins, who may not create other admins', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(adminUser)).post('/api/admin/promote/5');

      expect(res.status).toBe(403);
    });

    it('promotes a player when the caller is the owner', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/promote/5');

      expect(res.status).toBe(200);
    });

    it('refuses to promote an owner, so the owner cannot be silently demoted to admin', async () => {
      mockDbResponses = [[{ id: 1, displayName: 'Owner', role: 'owner' }], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/promote/1');

      expect(res.status).toBe(400);
      expect(dbCalls.some((c) => c.method === 'update')).toBe(false);
    });
  });

  describe('POST /api/admin/demote/:userId', () => {
    it('demotes an admin back to player when the caller is the owner', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'admin' }], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/demote/5');

      expect(res.status).toBe(200);
      const setCall = dbCalls.find((c) => c.method === 'set');
      expect(setCall?.args[0]).toEqual({ role: 'player' });
    });

    it('refuses to demote an owner, so the owner cannot be locked out', async () => {
      mockDbResponses = [[{ id: 1, displayName: 'Owner', role: 'owner' }], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/demote/1');

      expect(res.status).toBe(400);
      expect(dbCalls.some((c) => c.method === 'update')).toBe(false);
    });

    it('returns 400 when the target is already a player', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/demote/5');

      expect(res.status).toBe(400);
    });

    it('returns 404 when the target does not exist', async () => {
      mockDbResponses = [[], []];

      const res = await request(appFor(ownerUser)).post('/api/admin/demote/99');

      expect(res.status).toBe(404);
    });

    it('returns 403 for admins', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'admin' }], []];

      const res = await request(appFor(adminUser)).post('/api/admin/demote/5');

      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/admin/users/:userId', () => {
    it('returns 403 for admins, who may not delete accounts', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(adminUser))
        .delete('/api/admin/users/5')
        .send({ reason: 'cuenta duplicada' });

      expect(res.status).toBe(403);
    });

    it('returns 400 when no reason is given', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(ownerUser))
        .delete('/api/admin/users/5')
        .send({});

      expect(res.status).toBe(400);
    });

    it('returns 400 when the reason is only whitespace', async () => {
      mockDbResponses = [[{ id: 5, displayName: 'Target', role: 'player' }], []];

      const res = await request(appFor(ownerUser))
        .delete('/api/admin/users/5')
        .send({ reason: '   ' });

      expect(res.status).toBe(400);
    });

    it('returns 400 for a non-numeric user id', async () => {
      const res = await request(appFor(ownerUser))
        .delete('/api/admin/users/abc')
        .send({ reason: 'cuenta duplicada' });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/admin/users', () => {
    it('returns id, displayName, email and role for the owner', async () => {
      mockDbResponses = [[
        { id: 1, displayName: 'Owner', email: 'owner@test.com', role: 'owner' },
        { id: 5, displayName: 'Target', email: 't@test.com', role: 'player' },
      ]];

      const res = await request(appFor(ownerUser)).get('/api/admin/users');

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[1]).toEqual({ id: 5, displayName: 'Target', email: 't@test.com', role: 'player' });
    });

    it('returns 403 for admins, who may not enumerate emails and roles', async () => {
      mockDbResponses = [[]];

      const res = await request(appFor(adminUser)).get('/api/admin/users');

      expect(res.status).toBe(403);
    });
  });
});
