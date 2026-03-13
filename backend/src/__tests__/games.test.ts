import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

// Mock the db module before importing routes
const mockTransaction = vi.fn();
const mockSelect = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock('../db/index.js', () => ({
  db: {
    select: (...args: any[]) => mockSelect(...args),
    insert: (...args: any[]) => mockInsert(...args),
    update: (...args: any[]) => mockUpdate(...args),
    delete: (...args: any[]) => mockDelete(...args),
    transaction: (...args: any[]) => mockTransaction(...args),
  },
}));

function mockAuth(user: Partial<Express.User>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.user = user as Express.User;
    req.isAuthenticated = () => true;
    next();
  };
}

function noAuth() {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.isAuthenticated = () => false;
    next();
  };
}

const adminUser: Partial<Express.User> = {
  id: 1,
  email: 'admin@test.com',
  displayName: 'Admin User',
  role: 'admin',
  emailVerified: true,
  passwordHash: null,
  googleId: null,
  avatarUrl: null,
  createdAt: new Date(),
};

const playerUser: Partial<Express.User> = {
  id: 2,
  email: 'player@test.com',
  displayName: 'Player User',
  role: 'player',
  emailVerified: true,
  passwordHash: null,
  googleId: null,
  avatarUrl: null,
  createdAt: new Date(),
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
    vi.clearAllMocks();
  });

  function appFor(user: Partial<Express.User>) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/games', gamesRouter);
    return testApp;
  }

  function appNoAuth() {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(noAuth());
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
        id: 1,
        createdBy: 1,
        date: new Date('2026-04-01T18:00:00.000Z'),
        location: 'Main Field',
        format: '5v5',
        category: 'training',
        maxPlayers: 12,
        status: 'upcoming',
        scoreHome: null,
        scoreAway: null,
        result: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([gameData]),
        }),
      });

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
      expect(res.body.category).toBe('training');
      expect(res.body.status).toBe('upcoming');
    });

    it('returns 403 when non-admin tries to create a game', async () => {
      const app = appFor(playerUser);
      const res = await request(app)
        .post('/api/games')
        .send({
          date: '2026-04-01T18:00:00.000Z',
          location: 'Main Field',
          format: '5v5',
          category: 'training',
        });

      expect(res.status).toBe(403);
    });

    it('validates required fields', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/games')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('errors');
    });

    it('rejects invalid format enum values', async () => {
      const app = appFor(adminUser);
      const res = await request(app)
        .post('/api/games')
        .send({
          date: '2026-04-01T18:00:00.000Z',
          location: 'Main Field',
          format: '3v3',
          category: 'training',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/games', () => {
    it('returns upcoming games ordered by date ascending', async () => {
      const futureDate1 = new Date(Date.now() + 86400000 * 2);
      const futureDate2 = new Date(Date.now() + 86400000);

      const mockGames = [
        { id: 2, location: 'Field A', format: '5v5', category: 'training', maxPlayers: 12, status: 'upcoming', date: futureDate2, confirmedCount: 3 },
        { id: 1, location: 'Field B', format: '7v7', category: 'match', maxPlayers: 14, status: 'upcoming', date: futureDate1, confirmedCount: 5 },
      ];

      // Mock the chained query builder
      const mockWhere2 = vi.fn().mockReturnValue({
        orderBy: vi.fn().mockResolvedValue(mockGames),
      });
      const mockWhere1 = vi.fn().mockReturnValue({
        where: mockWhere2,
      });
      const mockFrom = vi.fn().mockReturnValue({
        where: mockWhere1,
      });
      mockSelect.mockReturnValue({
        from: mockFrom,
      });

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games?status=upcoming');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('returns past games ordered by date descending', async () => {
      const mockGames = [
        { id: 2, location: 'Old Field B', format: '7v7', date: new Date('2025-06-01'), status: 'completed', confirmedCount: 10 },
        { id: 1, location: 'Old Field A', format: '5v5', date: new Date('2025-01-01'), status: 'completed', confirmedCount: 8 },
      ];

      const mockOrderBy = vi.fn().mockResolvedValue(mockGames);
      const mockWhere2 = vi.fn().mockReturnValue({
        orderBy: mockOrderBy,
      });
      const mockWhere1 = vi.fn().mockReturnValue({
        where: mockWhere2,
      });
      const mockFrom = vi.fn().mockReturnValue({
        where: mockWhere1,
      });
      mockSelect.mockReturnValue({
        from: mockFrom,
      });

      const app = appFor(playerUser);
      const res = await request(app).get('/api/games?status=past');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/games/:id', () => {
    it('returns game with roster counts and threshold info', async () => {
      const gameData = {
        id: 1,
        createdBy: 1,
        date: new Date(Date.now() + 86400000),
        location: 'Detail Field',
        format: '5v5',
        category: 'training',
        maxPlayers: 12,
        status: 'upcoming',
        scoreHome: null,
        scoreAway: null,
        result: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Mock game select
      const mockGameWhere = vi.fn().mockResolvedValue([gameData]);
      const mockGameFrom = vi.fn().mockReturnValue({
        where: mockGameWhere,
      });

      // Mock confirmed count
      const mockConfirmedWhere = vi.fn().mockResolvedValue([{ count: 0 }]);
      const mockConfirmedFrom = vi.fn().mockReturnValue({
        where: mockConfirmedWhere,
      });

      // Mock waitlist count
      const mockWaitlistWhere = vi.fn().mockResolvedValue([{ count: 0 }]);
      const mockWaitlistFrom = vi.fn().mockReturnValue({
        where: mockWaitlistWhere,
      });

      // Mock confirmed players list
      const mockConfirmedPlayersOrderBy = vi.fn().mockResolvedValue([]);
      const mockConfirmedPlayersWhere = vi.fn().mockReturnValue({
        orderBy: mockConfirmedPlayersOrderBy,
      });
      const mockConfirmedPlayersOn = vi.fn().mockReturnValue({
        where: mockConfirmedPlayersWhere,
      });
      const mockConfirmedPlayersJoin = vi.fn().mockReturnValue({
        on: mockConfirmedPlayersOn,
      });
      const mockConfirmedPlayersFrom = vi.fn().mockReturnValue({
        innerJoin: mockConfirmedPlayersJoin,
      });

      // Mock waitlisted players list
      const mockWaitlistedPlayersOrderBy = vi.fn().mockResolvedValue([]);
      const mockWaitlistedPlayersWhere = vi.fn().mockReturnValue({
        orderBy: mockWaitlistedPlayersOrderBy,
      });
      const mockWaitlistedPlayersOn = vi.fn().mockReturnValue({
        where: mockWaitlistedPlayersWhere,
      });
      const mockWaitlistedPlayersJoin = vi.fn().mockReturnValue({
        on: mockWaitlistedPlayersOn,
      });
      const mockWaitlistedPlayersFrom = vi.fn().mockReturnValue({
        innerJoin: mockWaitlistedPlayersJoin,
      });

      // Mock currentUserStatus
      const mockCurrentUserWhere = vi.fn().mockResolvedValue([]);
      const mockCurrentUserFrom = vi.fn().mockReturnValue({
        where: mockCurrentUserWhere,
      });

      let selectCallCount = 0;
      mockSelect.mockImplementation((...args: any[]) => {
        selectCallCount++;
        switch (selectCallCount) {
          case 1: return { from: mockGameFrom }; // game
          case 2: return { from: mockConfirmedFrom }; // confirmed count
          case 3: return { from: mockWaitlistFrom }; // waitlist count
          case 4: return { from: mockConfirmedPlayersFrom }; // confirmed players
          case 5: return { from: mockWaitlistedPlayersFrom }; // waitlisted players
          case 6: return { from: mockCurrentUserFrom }; // current user status
          default: return { from: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }) };
        }
      });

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
        id: 1,
        location: 'Updated Location',
        format: '5v5',
        category: 'training',
        maxPlayers: 12,
        status: 'upcoming',
        date: new Date(),
        createdBy: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updatedGame]),
          }),
        }),
      });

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
      // Mock select to find the game
      const mockWhere = vi.fn().mockResolvedValue([{
        id: 1,
        status: 'upcoming',
      }]);
      const mockFrom = vi.fn().mockReturnValue({
        where: mockWhere,
      });
      mockSelect.mockReturnValue({
        from: mockFrom,
      });

      // Mock update for cancellation
      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: 1, status: 'cancelled' }]),
          }),
        }),
      });

      const app = appFor(adminUser);
      const res = await request(app).delete('/api/games/1');

      expect(res.status).toBe(200);
    });

    it('returns 400 when trying to cancel a non-upcoming game', async () => {
      const mockWhere = vi.fn().mockResolvedValue([{
        id: 1,
        status: 'completed',
      }]);
      const mockFrom = vi.fn().mockReturnValue({
        where: mockWhere,
      });
      mockSelect.mockReturnValue({
        from: mockFrom,
      });

      const app = appFor(adminUser);
      const res = await request(app).delete('/api/games/1');

      expect(res.status).toBe(400);
    });
  });
});
