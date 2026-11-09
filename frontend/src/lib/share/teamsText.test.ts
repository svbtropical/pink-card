import { describe, it, expect } from 'vitest';
import { buildTeamsMessage, formatTeamsDate } from './teamsText';

const base = {
  categoryLabel: 'Entrenamiento',
  dateLabel: 'Miércoles 11 nov, 17:35',
  location: 'San Siro',
  format: '5v5',
  teamAName: 'Equipo Javi',
  teamBName: 'Equipo Julian',
  teamA: [
    { id: 1, displayName: 'Aitor' },
    { id: 2, displayName: 'Javi' },
    { id: 3, displayName: 'DavidMurcia' },
  ],
  teamB: [
    { id: 4, displayName: 'Elias' },
    { id: 5, displayName: 'Julian' },
  ],
  captainAId: 2,
  captainBId: 5,
  ballBringers: [] as string[],
  gameUrl: null as string | null,
};

describe('buildTeamsMessage', () => {
  it('bolds the title so it stands out in a busy chat', () => {
    expect(buildTeamsMessage(base).split('\n')[0]).toBe('⚽ *Entrenamiento · GMadrid Fútbol Sala*');
  });

  it('says Partido for a match', () => {
    expect(buildTeamsMessage({ ...base, categoryLabel: 'Partido' })).toContain('*Partido · GMadrid');
  });

  it('puts the date behind a clock and the place behind a pin', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).toContain('🕐 Miércoles 11 nov, 17:35');
    expect(msg).toContain('📍 San Siro · 5v5');
  });

  it('bolds each team heading', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).toContain('*🔴 Equipo Javi*');
    expect(msg).toContain('*⚪ Equipo Julian*');
  });

  it('puts the captain first in their side and marks them', () => {
    const lines = buildTeamsMessage(base).split('\n');
    const headingAt = lines.indexOf('*🔴 Equipo Javi*');
    expect(lines[headingAt + 1]).toBe('• Javi (C)');
  });

  it('marks the right player when two share a name', () => {
    // This squad really does have two players called Elias.
    const msg = buildTeamsMessage({
      ...base,
      teamB: [
        { id: 4, displayName: 'Elias' },
        { id: 9, displayName: 'Elias' },
      ],
      captainBId: 9,
    });
    // Exactly one of them is marked, and the other is still listed.
    expect(msg.match(/• Elias \(C\)/g)).toHaveLength(1);
    expect(msg.match(/• Elias$/gm)).toHaveLength(1);
  });

  it('leaves the order alone when the side has no captain', () => {
    const msg = buildTeamsMessage({ ...base, captainAId: null });
    const lines = msg.split('\n');
    const headingAt = lines.indexOf('*🔴 Equipo Javi*');
    expect(lines[headingAt + 1]).toBe('• Aitor');
    // Team B still has its captain, so scope the check to this side.
    expect(lines.slice(headingAt + 1, headingAt + 4)).toEqual([
      '• Aitor',
      '• Javi',
      '• DavidMurcia',
    ]);
  });

  it('names a single ball bringer in the singular', () => {
    expect(buildTeamsMessage({ ...base, ballBringers: ['Elias'] })).toContain('*Balón:* Elias');
  });

  it('switches to the plural for several', () => {
    const msg = buildTeamsMessage({ ...base, ballBringers: ['Elias', 'Zack'] });
    expect(msg).toContain('*Balones:* Elias, Zack');
  });

  it('drops the ball line when nobody is bringing one', () => {
    expect(buildTeamsMessage(base)).not.toContain('Bal');
  });

  it('closes with a link to the game when there is one', () => {
    const msg = buildTeamsMessage({ ...base, gameUrl: 'https://pinkcard/games/9' });
    const lines = msg.trimEnd().split('\n');
    expect(lines[lines.length - 1]).toBe('https://pinkcard/games/9');
  });

  it('leaves the link out when there is none', () => {
    expect(buildTeamsMessage(base)).not.toContain('http');
  });

  it('keeps a team heading even when a side is empty', () => {
    expect(buildTeamsMessage({ ...base, teamB: [] })).toContain('*⚪ Equipo Julian*');
  });
});

describe('formatTeamsDate', () => {
  it('writes the weekday out, capitalised', () => {
    expect(formatTeamsDate('2026-07-25T12:00:00Z')).toMatch(/^Sábado 25 jul, \d{2}:\d{2}$/);
  });
});
