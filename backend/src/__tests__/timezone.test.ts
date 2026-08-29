import { describe, it, expect } from 'vitest';
import { zonedWallClockToUtc } from '../utils/timezone.js';

describe('zonedWallClockToUtc (Europe/Madrid)', () => {
  it('converts a summer (CEST, UTC+2) wall-clock time', () => {
    // Tue 28 Jul 2026, 20:45 in Madrid -> 18:45 UTC
    expect(zonedWallClockToUtc(2026, 6, 28, 20, 45).toISOString()).toBe('2026-07-28T18:45:00.000Z');
  });

  it('converts a winter (CET, UTC+1) wall-clock time', () => {
    // Tue 13 Jan 2026, 20:45 in Madrid -> 19:45 UTC
    expect(zonedWallClockToUtc(2026, 0, 13, 20, 45).toISOString()).toBe('2026-01-13T19:45:00.000Z');
  });

  it('handles the evening of a DST switch day', () => {
    // Spain moves to CEST on 29 Mar 2026; that evening is already +2
    expect(zonedWallClockToUtc(2026, 2, 29, 20, 0).toISOString()).toBe('2026-03-29T18:00:00.000Z');
  });
});
