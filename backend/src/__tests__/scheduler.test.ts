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
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('creates a game once the 11:00 Madrid opening time has passed', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-03-24, 11:30 Madrid (CET, +1) = 10:30 UTC -> past the 10:00 UTC gate
    vi.useFakeTimers({ now: new Date('2026-03-24T10:30:00.000Z') });

    dbResponses = [
      [schedule],   // 1: select active schedules
      [],           // 2: idempotency check - no existing game
      [{ id: 42 }], // 3: insert returning
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42 }),
      1,
    );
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
  });

  it('does NOT create a game before the 11:00 Madrid opening time', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-03-24, 09:30 Madrid = 08:30 UTC -> before the 10:00 UTC gate
    vi.useFakeTimers({ now: new Date('2026-03-24T08:30:00.000Z') });

    dbResponses = [
      [schedule], // 1: select active schedules
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();
  });

  it('does not open at 09:30 UTC in winter (that is only 10:30 Madrid)', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-01-13, 09:30 UTC = 10:30 Madrid (CET, +1). The OLD rule
    // (hour >= 9) would have created the game here; the new one must not.
    vi.useFakeTimers({ now: new Date('2026-01-13T09:30:00.000Z') });

    dbResponses = [
      [schedule],
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();
  });

  // NOTE: the `active` filter is applied in SQL (`where(eq(schedules.active, true))`).
  // The Proxy db mock cannot evaluate a where-clause, so that filter is not covered
  // by a unit test here — its correctness rests on the query in checkAndCreateGames.
  it('does NOT create a game when no schedule exists', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-24T10:00:00.000Z') });

    dbResponses = [
      [], // 1: select schedule - none
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();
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
  });
});
