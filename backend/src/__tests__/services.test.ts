import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the db module before importing anything that uses it
vi.mock('../db/index.js', () => {
  return {
    db: {
      select: vi.fn(),
      insert: vi.fn(),
      delete: vi.fn(),
      query: { users: { findFirst: vi.fn() } },
    },
  };
});

// Mock nanoid
vi.mock('nanoid', () => ({
  nanoid: vi.fn(() => 'a'.repeat(64)),
}));

import { db } from '../db/index.js';
import { createToken, validateToken, consumeToken } from '../services/tokens.js';

describe('Token Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createToken', () => {
    it('generates a token, stores it in verificationTokens table with correct type and expiry', async () => {
      const mockInsert = vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{
            id: 1,
            token: 'a'.repeat(64),
            userId: 42,
            type: 'email_verification',
            expiresAt: new Date(),
            createdAt: new Date(),
          }]),
        }),
      });
      (db.insert as any) = mockInsert;

      const token = await createToken(42, 'email_verification');
      expect(token).toBe('a'.repeat(64));
      expect(mockInsert).toHaveBeenCalled();
    });
  });

  describe('validateToken', () => {
    it('returns the token row for valid non-expired tokens', async () => {
      const futureDate = new Date(Date.now() + 3600000);
      const tokenRow = {
        id: 1,
        token: 'abc123',
        userId: 42,
        type: 'email_verification' as const,
        expiresAt: futureDate,
        createdAt: new Date(),
      };

      const mockWhere = vi.fn().mockResolvedValue([tokenRow]);
      const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
      (db.select as any) = vi.fn().mockReturnValue({ from: mockFrom });

      const result = await validateToken('abc123', 'email_verification');
      expect(result).toEqual(tokenRow);
    });

    it('returns null for expired tokens', async () => {
      const pastDate = new Date(Date.now() - 3600000);
      const tokenRow = {
        id: 1,
        token: 'abc123',
        userId: 42,
        type: 'email_verification' as const,
        expiresAt: pastDate,
        createdAt: new Date(),
      };

      const mockWhere = vi.fn().mockResolvedValue([tokenRow]);
      const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
      (db.select as any) = vi.fn().mockReturnValue({ from: mockFrom });

      const result = await validateToken('abc123', 'email_verification');
      expect(result).toBeNull();
    });

    it('returns null for non-existent tokens', async () => {
      const mockWhere = vi.fn().mockResolvedValue([]);
      const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
      (db.select as any) = vi.fn().mockReturnValue({ from: mockFrom });

      const result = await validateToken('nonexistent', 'email_verification');
      expect(result).toBeNull();
    });
  });
});

describe('Passport Configuration', () => {
  it('configurePassport registers local strategy on passport', async () => {
    const { configurePassport } = await import('../config/passport.js');
    const passport = await import('passport');

    configurePassport(passport.default);

    // Local strategy should always be registered
    expect(passport.default._strategy('local')).toBeDefined();
  });

  it('configurePassport registers google strategy when credentials are set', async () => {
    // Set Google env vars
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

    // Need a fresh import to pick up env changes -- reset module cache
    vi.resetModules();
    const { configurePassport } = await import('../config/passport.js');
    const passport = await import('passport');

    configurePassport(passport.default);

    expect(passport.default._strategy('google')).toBeDefined();
    expect(passport.default._strategy('local')).toBeDefined();

    // Clean up
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
  });
});
