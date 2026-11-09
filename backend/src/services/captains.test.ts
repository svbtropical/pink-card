import { describe, it, expect } from 'vitest';
import { pickCaptain } from './teams.js';

const p = (id: number, technique: number, stamina: number, positioning: number) =>
  ({ id, technique, stamina, positioning });

describe('pickCaptain', () => {
  it('picks the highest rated player on the side', () => {
    expect(pickCaptain([p(1, 3, 3, 3), p(2, 5, 5, 5), p(3, 4, 4, 4)])).toBe(2);
  });

  it('breaks ties by lowest id so repeat generation is stable', () => {
    expect(pickCaptain([p(7, 5, 5, 5), p(3, 5, 5, 5), p(9, 5, 5, 5)])).toBe(3);
  });

  it('compares on the average, not on any single attribute', () => {
    // id 1 has the best technique, id 2 the better overall player.
    expect(pickCaptain([p(1, 5, 1, 1), p(2, 4, 4, 4)])).toBe(2);
  });

  it('returns null for an empty side', () => {
    expect(pickCaptain([])).toBeNull();
  });
});
