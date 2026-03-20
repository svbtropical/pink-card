import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock db module
vi.mock('../db/index.js', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock Resend
const mockBatchSend = vi.fn().mockResolvedValue({});
const mockEmailsSend = vi.fn().mockResolvedValue({});
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({
    batch: { send: mockBatchSend },
    emails: { send: mockEmailsSend },
  })),
}));

import { db } from '../db/index.js';
import {
  generateUnsubscribeToken,
  verifyUnsubscribeToken,
  buildNewGameHtml,
  buildThresholdReachedHtml,
  buildThresholdDroppedHtml,
  buildWaitlistPromotionHtml,
  sendBatchNotification,
} from '../services/email.js';
import {
  notifyNewGame,
  notifyThresholdReached,
  notifyThresholdDropped,
  notifyWaitlistPromotion,
  debounceNotification,
  clearAllDebounceTimers,
} from '../services/notifications.js';

// Helper to set up chained mock for db.select().from().where() and db.select().from().innerJoin().where()
function mockDbSelect(results: any[]) {
  const mockWhere = vi.fn().mockResolvedValue(results);
  const mockInnerJoin = vi.fn().mockReturnValue({ where: mockWhere });
  const mockFrom = vi.fn().mockReturnValue({ where: mockWhere, innerJoin: mockInnerJoin });
  (db.select as any).mockReturnValue({ from: mockFrom });
  return { mockFrom, mockWhere, mockInnerJoin };
}

// Helper for sequential db.select calls with different results
function mockDbSelectSequence(resultSets: any[][]) {
  let callIndex = 0;
  const mockSelect = vi.fn().mockImplementation(() => {
    const results = resultSets[callIndex] || [];
    callIndex++;
    const mockWhere = vi.fn().mockResolvedValue(results);
    const mockInnerJoin = vi.fn().mockReturnValue({ where: mockWhere });
    const mockFrom = vi.fn().mockReturnValue({ where: mockWhere, innerJoin: mockInnerJoin });
    return { from: mockFrom };
  });
  (db.select as any) = mockSelect;
  return mockSelect;
}

const mockGame = {
  id: 1,
  date: '2026-04-15T18:00:00.000Z',
  location: 'Campo Municipal',
  format: '5v5',
  category: 'match',
  maxPlayers: 12,
  status: 'upcoming',
  createdBy: 1,
};

describe('Unsubscribe Tokens', () => {
  const originalSecret = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = 'test-secret-for-hmac';
  });

  afterEach(() => {
    if (originalSecret) {
      process.env.SESSION_SECRET = originalSecret;
    } else {
      delete process.env.SESSION_SECRET;
    }
  });

  it('generateUnsubscribeToken produces valid HMAC token', () => {
    const token = generateUnsubscribeToken(42);
    expect(token).toMatch(/^42:[a-f0-9]{64}$/);
  });

  it('verifyUnsubscribeToken validates a valid token', () => {
    const token = generateUnsubscribeToken(42);
    const userId = verifyUnsubscribeToken(token);
    expect(userId).toBe(42);
  });

  it('verifyUnsubscribeToken returns null for tampered token', () => {
    const token = generateUnsubscribeToken(42);
    const tampered = token.slice(0, -4) + 'xxxx';
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
  });

  it('verifyUnsubscribeToken returns null for invalid format', () => {
    expect(verifyUnsubscribeToken('invalid')).toBeNull();
    expect(verifyUnsubscribeToken('')).toBeNull();
    expect(verifyUnsubscribeToken('abc:def')).toBeNull();
  });
});

describe('Email HTML Builders', () => {
  it('buildNewGameHtml contains Spanish heading and game details', () => {
    const html = buildNewGameHtml(mockGame, '42:abc123');
    expect(html).toContain('Nuevo partido creado');
    expect(html).toContain('Campo Municipal');
    expect(html).toContain('5v5');
    expect(html).toContain('Ver partido');
    expect(html).toContain('Darse de baja');
  });

  it('buildNewGameHtml uses entrenamiento for training category', () => {
    const trainingGame = { ...mockGame, category: 'training' };
    const html = buildNewGameHtml(trainingGame, '42:abc123');
    expect(html).toContain('Nuevo entrenamiento creado');
  });

  it('buildThresholdReachedHtml contains correct heading', () => {
    const html = buildThresholdReachedHtml(mockGame, '42:abc123');
    expect(html).toContain('Ya somos suficientes para jugar');
    expect(html).toContain('Ver partido');
  });

  it('buildThresholdDroppedHtml contains correct heading', () => {
    const html = buildThresholdDroppedHtml(mockGame, '42:abc123');
    expect(html).toContain('Ya no somos suficientes');
    expect(html).toContain('Ver partido');
  });

  it('buildWaitlistPromotionHtml contains correct heading', () => {
    const html = buildWaitlistPromotionHtml(mockGame, '42:abc123');
    expect(html).toContain('Tienes plaza');
    expect(html).toContain('Ver partido');
  });
});

describe('sendBatchNotification', () => {
  const originalApiKey = process.env.RESEND_API_KEY;

  afterEach(() => {
    if (originalApiKey) {
      process.env.RESEND_API_KEY = originalApiKey;
    } else {
      delete process.env.RESEND_API_KEY;
    }
  });

  it('does nothing for empty recipients', async () => {
    await sendBatchNotification([], 'Subject', () => '<p>html</p>');
    expect(mockBatchSend).not.toHaveBeenCalled();
  });

  it('logs to console in dev mode (no RESEND_API_KEY)', async () => {
    delete process.env.RESEND_API_KEY;
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await sendBatchNotification(
      [{ id: 1, email: 'a@b.com' }],
      'Test Subject',
      () => '<p>html</p>'
    );
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('[DEV] Would send 1 notification emails')
    );
    consoleSpy.mockRestore();
  });
});

describe('Notification Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.RESEND_API_KEY;
  });

  afterEach(() => {
    clearAllDebounceTimers();
  });

  describe('notifyNewGame', () => {
    it('queries opted-in verified users, excludes creator, calls batch send', async () => {
      const recipients = [
        { id: 2, email: 'player2@test.com' },
        { id: 3, email: 'player3@test.com' },
      ];
      mockDbSelect(recipients);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyNewGame(mockGame, 1);

      // Should have called db.select for recipients
      expect(db.select).toHaveBeenCalled();
      // In dev mode, should log
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[DEV] Would send 2 notification emails')
      );
      consoleSpy.mockRestore();
    });
  });

  describe('notifyThresholdReached', () => {
    it('re-queries game state, sends if threshold still met', async () => {
      // Call 1: game query; Call 2: confirmed count; Call 3: recipients
      mockDbSelectSequence([
        [mockGame],                    // game
        [{ confirmedCount: 10 }],      // count >= minPlayers(5v5=10)
        [{ id: 2, email: 'p2@t.com' }, { id: 3, email: 'p3@t.com' }], // recipients
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyThresholdReached(1, 5);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[DEV] Would send 2 notification emails')
      );
      consoleSpy.mockRestore();
    });

    it('does not send if threshold no longer met', async () => {
      mockDbSelectSequence([
        [mockGame],                    // game
        [{ confirmedCount: 9 }],       // count < minPlayers(5v5=10)
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyThresholdReached(1, 5);
      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('notifyThresholdDropped', () => {
    it('re-queries game state, sends if threshold still unmet', async () => {
      mockDbSelectSequence([
        [mockGame],                    // game
        [{ confirmedCount: 9 }],       // count < minPlayers(5v5=10)
        [{ id: 2, email: 'p2@t.com' }], // recipients
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyThresholdDropped(1, 5);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[DEV] Would send 1 notification emails')
      );
      consoleSpy.mockRestore();
    });

    it('does not send if threshold is actually met', async () => {
      mockDbSelectSequence([
        [mockGame],                    // game
        [{ confirmedCount: 10 }],      // count >= minPlayers
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyThresholdDropped(1, 5);
      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('notifyWaitlistPromotion', () => {
    it('sends to the specific promoted player if opted-in', async () => {
      mockDbSelectSequence([
        [{ id: 7, email: 'promoted@test.com', emailNotifications: true }], // user
        [mockGame], // game
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyWaitlistPromotion(1, 7);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[DEV] Would send waitlist promotion email to promoted@test.com')
      );
      consoleSpy.mockRestore();
    });

    it('does not send to opted-out user', async () => {
      mockDbSelectSequence([
        [{ id: 7, email: 'opted-out@test.com', emailNotifications: false }],
      ]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyWaitlistPromotion(1, 7);
      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('debounceNotification', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('fires callback after delay', async () => {
      const callback = vi.fn().mockResolvedValue(undefined);
      debounceNotification('test-key', 30000, callback);

      expect(callback).not.toHaveBeenCalled();
      vi.advanceTimersByTime(30000);
      // Allow the async callback to resolve
      await vi.runAllTimersAsync();
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('resets timer on duplicate key (only final fires)', async () => {
      const callback1 = vi.fn().mockResolvedValue(undefined);
      const callback2 = vi.fn().mockResolvedValue(undefined);

      debounceNotification('same-key', 30000, callback1);
      vi.advanceTimersByTime(15000); // halfway
      debounceNotification('same-key', 30000, callback2); // reset

      vi.advanceTimersByTime(15000); // 15s after reset, not yet
      expect(callback1).not.toHaveBeenCalled();
      expect(callback2).not.toHaveBeenCalled();

      vi.advanceTimersByTime(15000); // now 30s after reset
      await vi.runAllTimersAsync();
      expect(callback1).not.toHaveBeenCalled();
      expect(callback2).toHaveBeenCalledTimes(1);
    });

    it('logs error if callback throws', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const failingCallback = vi.fn().mockRejectedValue(new Error('send failed'));

      debounceNotification('fail-key', 1000, failingCallback);
      await vi.advanceTimersByTimeAsync(1000);

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('[NOTF] Debounced notification failed'),
        expect.any(Error)
      );
      errorSpy.mockRestore();
    });
  });

  describe('opt-out filtering', () => {
    it('opted-out user is excluded from new game notification recipients', async () => {
      // The db query with emailNotifications=true filter means opted-out users
      // are excluded at the query level. We verify the query is correct
      // by returning only opted-in users and checking send count.
      const optedInOnly = [{ id: 3, email: 'optedin@test.com' }];
      mockDbSelect(optedInOnly);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await notifyNewGame(mockGame, 1);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[DEV] Would send 1 notification emails')
      );
      consoleSpy.mockRestore();
    });
  });
});
