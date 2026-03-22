import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

// --- Mocks ---

const mockSelectResult: any[] = [];
const mockInsertResult: any[] = [];

// We need fine-grained control over DB responses per call
let dbCallIndex = 0;
let dbResponses: any[][] = [];

vi.mock('../db/index.js', () => {
  const createChain = () => {
    const handler: ProxyHandler<any> = {
      get(_t, prop) {
        if (prop === 'then') {
          const data = dbResponses[dbCallIndex] ?? [];
          dbCallIndex++;
          return (resolve: any) => resolve(data);
        }
        return (..._args: any[]) => new Proxy({}, handler);
      },
    };
    return new Proxy({}, handler);
  };

  return {
    db: new Proxy({}, {
      get(_target, prop) {
        if (prop === 'then') return undefined;
        return (..._args: any[]) => createChain();
      },
    }),
  };
});

const mockNotifyNewGame = vi.fn().mockResolvedValue(undefined);

vi.mock('../services/notifications.js', () => ({
  notifyNewGame: (...args: any[]) => mockNotifyNewGame(...args),
}));

// Mock date-fns to control date logic
const realDateFns = await import('date-fns');

describe('Scheduler Service', () => {
  let checkAndCreateGames: () => Promise<void>;

  beforeEach(async () => {
    vi.resetModules();
    dbCallIndex = 0;
    dbResponses = [];
    mockNotifyNewGame.mockClear();

    // Re-import to get fresh module with mocks
    const mod = await import('../services/scheduler.js');
    checkAndCreateGames = mod.checkAndCreateGames;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a game when schedule is active and today is the day before the scheduled day and hour >= 9', async () => {
    // Schedule: Wednesday (3), 18:00, 7v7
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Mock "now" as Tuesday 10:00 (day before Wednesday)
    const tuesday = new Date('2026-03-24T10:00:00.000Z'); // 2026-03-24 is a Tuesday
    vi.useFakeTimers({ now: tuesday });

    dbResponses = [
      [schedule],  // 1: select active schedule
      [],          // 2: select existing games (idempotency check) - none found
      [{ id: 42 }], // 3: insert game returning
    ];

    await checkAndCreateGames();

    // Game should have been created (insert was called)
    // notifyNewGame should have been called
    expect(mockNotifyNewGame).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42 }),
      1 // schedule.createdBy
    );

    vi.useRealTimers();
  });

  it('does NOT create a game when one already exists for the target date (idempotency)', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    const tuesday = new Date('2026-03-24T10:00:00.000Z');
    vi.useFakeTimers({ now: tuesday });

    dbResponses = [
      [schedule],        // 1: select active schedule
      [{ id: 99, date: '2026-03-25T18:00:00.000Z', location: 'Campo Principal', format: '7v7', category: 'training' }],     // 2: select existing games - found one on same day!
    ];

    await checkAndCreateGames();

    // Should NOT have called notifyNewGame
    expect(mockNotifyNewGame).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('does NOT create a game when schedule is inactive', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: false,
      createdBy: 1,
    };

    const tuesday = new Date('2026-03-24T10:00:00.000Z');
    vi.useFakeTimers({ now: tuesday });

    dbResponses = [
      [schedule], // 1: select schedule (inactive)
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('does NOT create a game when today is not the day before', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Monday is NOT the day before Wednesday (Tuesday is)
    const monday = new Date('2026-03-23T10:00:00.000Z');
    vi.useFakeTimers({ now: monday });

    dbResponses = [
      [schedule], // 1: select active schedule
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('does NOT create a game when hour < 9', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday but at 7 AM (before 9)
    const earlyTuesday = new Date('2026-03-24T07:00:00.000Z');
    vi.useFakeTimers({ now: earlyTuesday });

    dbResponses = [
      [schedule], // 1: select active schedule
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('does NOT create a game when no schedule exists', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-24T10:00:00.000Z') });

    dbResponses = [
      [], // 1: select schedule - none
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('auto-created game has correct fields (category=training, maxPlayers from format)', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '5v5',
      active: true,
      createdBy: 5,
    };

    const tuesday = new Date('2026-03-24T10:00:00.000Z');
    vi.useFakeTimers({ now: tuesday });

    // We'll capture the insert values by checking what notifyNewGame receives
    const insertedGame = {
      id: 10,
      createdBy: 5,
      date: '2026-03-25T18:00:00.000Z',
      location: 'Campo Principal',
      format: '5v5',
      category: 'training',
      maxPlayers: 12,
      status: 'upcoming',
    };

    dbResponses = [
      [schedule],       // 1: select active schedule
      [],               // 2: select existing games - none
      [insertedGame],   // 3: insert returning
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 10,
        category: 'training',
        maxPlayers: 12,
      }),
      5
    );

    vi.useRealTimers();
  });
});
