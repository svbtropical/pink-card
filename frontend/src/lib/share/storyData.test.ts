import { describe, it, expect } from 'vitest';
import { canShareResult, toStoryCardProps, formatStoryDate, pickMvpName } from './storyData';
import type { Game } from '$lib/api/client';

const base: Game = {
  id: 1, createdBy: 1, date: '2026-07-25T12:00:00Z', location: 'Polideportivo',
  format: '5v5', category: 'match', maxPlayers: 10, status: 'completed',
  scoreHome: 6, scoreAway: 2, result: '6-2', confirmedCount: 10, ballCount: 1,
  waitlistedCount: 0, minPlayers: 8, mvpWinnerName: 'Aitor',
  captainHomeName: 'Aitor', captainAwayName: 'Julián',
};

describe('canShareResult', () => {
  it('is true for a completed match with a score', () => {
    expect(canShareResult(base)).toBe(true);
  });
  it('is true for a scored training (trainings are scrimmages with a result too)', () => {
    expect(canShareResult({ ...base, category: 'training' })).toBe(true);
  });
  it('is true for a scored game still marked upcoming (past/seeded game)', () => {
    // Historic/seeded games keep status 'upcoming' but carry a score; they are
    // shown as finished (isPast) and must be shareable.
    expect(canShareResult({ ...base, status: 'upcoming' })).toBe(true);
  });
  it('is false for cancelled games or a missing score', () => {
    expect(canShareResult({ ...base, status: 'cancelled' })).toBe(false);
    expect(canShareResult({ ...base, scoreHome: null })).toBe(false);
    expect(canShareResult({ ...base, scoreAway: null })).toBe(false);
  });
});

describe('toStoryCardProps', () => {
  it('maps a full match (MVP name is passed in, not read from the game)', () => {
    expect(toStoryCardProps(base, 'Aitor')).toEqual({
      scoreHome: 6, scoreAway: 2, teamHome: 'Equipo Aitor', teamAway: 'Equipo Julián',
      format: '5v5', dateLabel: '25 JUL 2026', typeLabel: 'Partido', mvpName: 'Aitor',
    });
  });
  it('labels trainings as Entrenamiento and matches as Partido', () => {
    expect(toStoryCardProps({ ...base, category: 'training' }, null).typeLabel).toBe('Entrenamiento');
    expect(toStoryCardProps({ ...base, category: 'match' }, null).typeLabel).toBe('Partido');
  });
  it('falls back when captains missing and drops a blank MVP name', () => {
    const p = toStoryCardProps({ ...base, captainHomeName: null, captainAwayName: '  ' }, '  ');
    expect(p.teamHome).toBe('Equipo Local');
    expect(p.teamAway).toBe('Equipo Visitante');
    expect(p.mvpName).toBeNull();
  });
});

describe('pickMvpName', () => {
  it('returns null when there are no MVP winners', () => {
    expect(pickMvpName([])).toBeNull();
  });
  it('returns the sole winner when there is no tie', () => {
    expect(pickMvpName([{ displayName: 'Aitor' }])).toBe('Aitor');
  });
  it('picks one of the tied winners on a draw', () => {
    const tied = [{ displayName: 'Aitor' }, { displayName: 'Julián' }, { displayName: 'Marco' }];
    const names = tied.map((t) => t.displayName);
    for (let i = 0; i < 30; i++) {
      expect(names).toContain(pickMvpName(tied));
    }
  });
});

describe('formatStoryDate', () => {
  it('formats as DD MON YYYY uppercase', () => {
    expect(formatStoryDate('2026-07-25T12:00:00Z')).toBe('25 JUL 2026');
  });
});
