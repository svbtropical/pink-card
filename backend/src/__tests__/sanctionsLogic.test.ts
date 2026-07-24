import { describe, it, expect } from 'vitest';
import { POINTS, THRESHOLD, GAMES_BAN, SEVERE_BAN_DAYS, pointsFor, sumPoints, reachesThreshold, banEndDate, gamesRemaining } from '../services/sanctionsLogic.js';

describe('sanctionsLogic', () => {
  it('has the agreed weights and thresholds', () => {
    expect(POINTS).toEqual({ small: 1, medium: 3, severe: 6 });
    expect(THRESHOLD).toBe(3);
    expect(GAMES_BAN).toBe(2);
    expect(SEVERE_BAN_DAYS).toBe(30);
  });

  it('pointsFor maps each level', () => {
    expect(pointsFor('small')).toBe(1);
    expect(pointsFor('medium')).toBe(3);
    expect(pointsFor('severe')).toBe(6);
  });

  it('sumPoints adds point values', () => {
    expect(sumPoints([{ points: 1 }, { points: 3 }])).toBe(4);
    expect(sumPoints([])).toBe(0);
  });

  it('reachesThreshold: single-level triggers (3 small / 1 medium / 1 severe)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 1 }, { points: 1 }]))).toBe(true); // 3 small
    expect(reachesThreshold(sumPoints([{ points: 3 }]))).toBe(true); // 1 medium
    expect(reachesThreshold(sumPoints([{ points: 6 }]))).toBe(true); // 1 severe
  });

  it('reachesThreshold: mixes combine (1 small + 1 medium = 4)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 3 }]))).toBe(true);
  });

  it('reachesThreshold: below 3 does not trigger (2 small = 2)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 1 }]))).toBe(false);
  });

  it('banEndDate adds days (default 30)', () => {
    expect(banEndDate('2026-01-01 00:00:00')).toBe('2026-01-31 00:00:00');
    expect(banEndDate('2026-01-01 00:00:00', 7)).toBe('2026-01-08 00:00:00');
  });

  it('gamesRemaining floors at 0', () => {
    expect(gamesRemaining(2, 0)).toBe(2);
    expect(gamesRemaining(2, 1)).toBe(1);
    expect(gamesRemaining(2, 2)).toBe(0);
    expect(gamesRemaining(2, 3)).toBe(0);
  });
});
