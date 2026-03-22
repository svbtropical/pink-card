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

  const sampleSchedule = {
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

  const validPayload = {
    dayOfWeek: 3,
    time: '18:00',
    location: 'Campo Principal',
    format: '7v7',
    active: true,
  };

  describe('GET /api/schedule', () => {
    it('returns all schedules as an array', async () => {
      mockDbResponses = [[sampleSchedule]];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/schedule');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].dayOfWeek).toBe(3);
    });

    it('returns empty array if no schedules exist', async () => {
      mockDbResponses = [[]];

      const app = appFor(playerUser);
      const res = await request(app).get('/api/schedule');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('POST /api/schedule', () => {
    it('creates a new schedule (admin only)', async () => {
      mockDbResponses = [[sampleSchedule]]; // insert returning

      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/schedule')
        .send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body.dayOfWeek).toBe(3);
      expect(res.body.location).toBe('Campo Principal');
    });

    it('returns 403 when non-admin tries POST', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/schedule')
        .send(validPayload);

      expect(res.status).toBe(403);
    });
  });

  describe('PUT /api/schedule/:id', () => {
    it('updates an existing schedule (admin only)', async () => {
      const updated = { ...sampleSchedule, time: '20:00' };
      mockDbResponses = [[updated]]; // update returning

      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send({ ...validPayload, time: '20:00' });

      expect(res.status).toBe(200);
      expect(res.body.time).toBe('20:00');
    });

    it('returns 403 when non-admin tries PUT', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send(validPayload);

      expect(res.status).toBe(403);
    });

    it('rejects invalid dayOfWeek (outside 0-6)', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send({ ...validPayload, dayOfWeek: 7 });

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('errors');
    });

    it('rejects empty location', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send({ ...validPayload, location: '' });

      expect(res.status).toBe(400);
    });

    it('rejects invalid format', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send({ ...validPayload, format: '3v3' });

      expect(res.status).toBe(400);
    });

    it('rejects invalid time format', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .put('/api/schedule/1')
        .send({ ...validPayload, time: '25:70' });

      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /api/schedule/:id', () => {
    it('deletes a schedule (admin only)', async () => {
      mockDbResponses = [[sampleSchedule]]; // delete returning

      const app = appFor(adminUser);
      const res = await request(app).delete('/api/schedule/1');

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Schedule deleted');
    });

    it('returns 403 when non-admin tries DELETE', async () => {
      const app = appFor(playerUser);
      const res = await request(app).delete('/api/schedule/1');

      expect(res.status).toBe(403);
    });
  });
});
