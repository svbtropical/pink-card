import { describe, it, expect } from 'vitest';
import { pickCaptain } from './captains.js';

const p = (id: number) => ({ id });

describe('pickCaptain', () => {
  it('returns null for an empty side', () => {
    expect(pickCaptain([])).toBeNull();
  });

  it('returns the only player on a one-man side', () => {
    expect(pickCaptain([p(4)])).toBe(4);
  });

  it('always returns someone who is actually on the side', () => {
    const ids = [3, 7, 9, 12];
    for (let i = 0; i < 50; i++) {
      expect(ids).toContain(pickCaptain(ids.map(p)));
    }
  });

  it('gives every player a turn rather than settling on one', () => {
    const ids = [1, 2, 3, 4];
    const seen = new Set<number | null>();
    for (let i = 0; i < 200; i++) seen.add(pickCaptain(ids.map(p)));
    expect(seen.size).toBe(ids.length);
  });

  it('takes its randomness from the generator it is given', () => {
    // 0.0 lands on the first entry, just under 1.0 on the last.
    expect(pickCaptain([p(10), p(20), p(30)], () => 0)).toBe(10);
    expect(pickCaptain([p(10), p(20), p(30)], () => 0.999)).toBe(30);
  });
});
