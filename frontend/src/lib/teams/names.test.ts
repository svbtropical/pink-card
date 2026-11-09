import { describe, it, expect } from 'vitest';
import { teamLabel } from './names';

describe('teamLabel', () => {
  it('names the team after its captain', () => {
    expect(teamLabel('Cristian', 'A')).toBe('Equipo Cristian');
  });

  it('falls back when no captain is set', () => {
    expect(teamLabel(null, 'A')).toBe('Equipo A');
  });

  it('treats a blank captain name as no captain', () => {
    expect(teamLabel('   ', 'B')).toBe('Equipo B');
  });

  it('trims a padded captain name', () => {
    expect(teamLabel('  Manoli  ', 'B')).toBe('Equipo Manoli');
  });

  it('accepts undefined as no captain', () => {
    expect(teamLabel(undefined, 'Local')).toBe('Equipo Local');
  });
});
