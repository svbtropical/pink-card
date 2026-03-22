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

describe('Schedule CRUD Routes', () => {
  let scheduleRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/schedule.js');
    scheduleRouter = mod.scheduleRouter;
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
    testApp.use('/api/schedule', scheduleRouter);
    return testApp;
  }

  describe('PUT /api/schedule', () => {
    it('creates/updates a recurring schedule (admin-only, returns schedule object)', async () => {
      const scheduleData = {
        id: 1,
        dayOfWeek: 3, // Wednesday
        time: '18:00',
        location: 'Campo Principal',
        format: '7v7',
        active: true,
        createdBy: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // delete all existing + insert new
      mockDbResponses = [
        [],          // delete all
        [scheduleData], // insert returning
      ];

      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '18:00',
          location: 'Campo Principal',
          format: '7v7',
          active: true,
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('id');
      expect(res.body.dayOfWeek).toBe(3);
      expect(res.body.time).toBe('18:00');
      expect(res.body.location).toBe('Campo Principal');
      expect(res.body.format).toBe('7v7');
      expect(res.body.active).toBe(true);
    });

    it('deactivates the schedule with active=false', async () => {
      const scheduleData = {
        id: 1,
        dayOfWeek: 3,
        time: '18:00',
        location: 'Campo Principal',
        format: '7v7',
        active: false,
        createdBy: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockDbResponses = [
        [],             // delete all
        [scheduleData], // insert returning
      ];

      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '18:00',
          location: 'Campo Principal',
          format: '7v7',
          active: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.active).toBe(false);
    });

    it('returns 403 when non-admin tries PUT /api/schedule', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '18:00',
          location: 'Campo Principal',
          format: '7v7',
          active: true,
        });

      expect(res.status).toBe(403);
    });

    it('rejects invalid dayOfWeek (outside 0-6)', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 7,
          time: '18:00',
          location: 'Campo Principal',
          format: '7v7',
          active: true,
        });

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('errors');
    });

    it('rejects empty location', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '18:00',
          location: '',
          format: '7v7',
          active: true,
        });

      expect(res.status).toBe(400);
    });

    it('rejects invalid format', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '18:00',
          location: 'Campo Principal',
          format: '3v3',
          active: true,
        });

      expect(res.status).toBe(400);
    });

    it('rejects invalid time format', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule')
        .send({
          dayOfWeek: 3,
          time: '25:70',
          location: 'Campo Principal',
          format: '7v7',
          active: true,
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/schedule', () => {
    it('returns the active schedule', async () => {
      const scheduleData = {
        id: 1,
        dayOfWeek: 3,
        time: '18:00',
        location: 'Campo Principal',
        format: '7v7',
        active: true,
        createdBy: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockDbResponses = [[scheduleData]];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/schedule');

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('id');
      expect(res.body.dayOfWeek).toBe(3);
    });

    it('returns 404 if no schedule exists', async () => {
      mockDbResponses = [[]];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/schedule');

      expect(res.status).toBe(404);
    });
  });
});
