import { describe, it, expect } from 'vitest';
import { nextOccurrence, OPEN_HOUR } from '../services/scheduleOccurrence.js';

// 2026-03-24 is a Tuesday; 2026-03-25 a Wednesday.
const WEDNESDAY = 3;

describe('nextOccurrence', () => {
  it('finds the next occurrence of the scheduled weekday', () => {
    // Monday 2026-03-23, 10:00 Madrid -> next Wednesday is 2026-03-25
    const { gameDate } = nextOccurrence(
      { dayOfWeek: WEDNESDAY, time: '18:00' },
      new Date('2026-03-23T09:00:00.000Z'),
    );
    // 18:00 Madrid in March (CET, +1) -> 17:00 UTC
    expect(gameDate.toISOString()).toBe('2026-03-25T17:00:00.000Z');
  });

  it('rolls to next week when today IS the scheduled weekday', () => {
    // Wednesday 2026-03-25 -> must NOT return today, but 2026-04-01
    const { gameDate } = nextOccurrence(
      { dayOfWeek: WEDNESDAY, time: '18:00' },
      new Date('2026-03-25T09:00:00.000Z'),
    );
    expect(gameDate.toISOString()).toBe('2026-04-01T16:00:00.000Z'); // April = CEST, +2
  });

  it('opens at 11:00 Madrid the day before, in winter (CET, +1 -> 10:00 UTC)', () => {
    const { opensAt } = nextOccurrence(
      { dayOfWeek: 2 /* Tuesday */, time: '20:45' },
      new Date('2026-01-12T09:00:00.000Z'), // Monday 12 Jan
    );
    expect(opensAt.toISOString()).toBe('2026-01-12T10:00:00.000Z');
  });

  it('opens at 11:00 Madrid the day before, in summer (CEST, +2 -> 09:00 UTC)', () => {
    const { opensAt } = nextOccurrence(
      { dayOfWeek: 2 /* Tuesday */, time: '20:45' },
      new Date('2026-07-27T05:00:00.000Z'), // Monday 27 Jul
    );
    expect(opensAt.toISOString()).toBe('2026-07-27T09:00:00.000Z');
  });

  it('opens exactly one calendar day before the game, across the DST boundary', () => {
    // Spain springs forward on Sunday 2026-03-29. Game Monday 2026-03-30,
    // so it opens Sunday 2026-03-29 at 11:00 Madrid, which is already CEST (+2).
    const { gameDate, opensAt } = nextOccurrence(
      { dayOfWeek: 1 /* Monday */, time: '20:00' },
      new Date('2026-03-27T09:00:00.000Z'), // Friday
    );
    expect(gameDate.toISOString()).toBe('2026-03-30T18:00:00.000Z');
    expect(opensAt.toISOString()).toBe('2026-03-29T09:00:00.000Z');
  });

  it('exposes the opening hour as a constant', () => {
    expect(OPEN_HOUR).toBe(11);
  });
});
