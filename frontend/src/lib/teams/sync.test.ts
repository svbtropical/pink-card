import { describe, it, expect } from 'vitest';
import { teamsOutOfSync } from './sync';

describe('teamsOutOfSync', () => {
  it('is false when every confirmed player is on a team', () => {
    expect(teamsOutOfSync(10, 5, 5)).toBe(false);
  });

  it('is false for an odd roster split as evenly as it can be', () => {
    expect(teamsOutOfSync(11, 6, 5)).toBe(false);
  });

  it('is true after a player is removed from the roster', () => {
    // Teams were built for 10, an admin took one player out.
    expect(teamsOutOfSync(9, 5, 5)).toBe(true);
  });

  it('is true when someone joined after the teams were generated', () => {
    expect(teamsOutOfSync(11, 5, 5)).toBe(true);
  });

  it('is false when no teams have been generated at all', () => {
    expect(teamsOutOfSync(10, 0, 0)).toBe(false);
  });
});
