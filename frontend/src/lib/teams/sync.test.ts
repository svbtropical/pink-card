import { describe, it, expect } from 'vitest';
import { teamsOutOfSync } from './sync';

describe('teamsOutOfSync', () => {
  it('is false when the sides are even', () => {
    expect(teamsOutOfSync(10, 5, 5)).toBe(false);
  });

  it('is false for an odd roster split as evenly as it can be', () => {
    expect(teamsOutOfSync(11, 6, 5)).toBe(false);
  });

  it('is false when a removal still leaves playable sides', () => {
    // 5v4 with one player taken off team A -- 4v4 is fine, no need to redo.
    expect(teamsOutOfSync(8, 4, 4)).toBe(false);
  });

  it('is true when a removal leaves one side short', () => {
    // 5v4 with the removal taken out of team B.
    expect(teamsOutOfSync(8, 5, 3)).toBe(true);
  });

  it('is true when someone joined after the teams were generated', () => {
    // 11 confirmed but only 10 carry a team assignment.
    expect(teamsOutOfSync(11, 5, 5)).toBe(true);
  });

  it('is false when no teams have been generated at all', () => {
    expect(teamsOutOfSync(10, 0, 0)).toBe(false);
  });
});
