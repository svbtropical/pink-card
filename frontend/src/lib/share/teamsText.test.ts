import { describe, it, expect } from 'vitest';
import { buildTeamsMessage, formatTeamsDate } from './teamsText';

const base = {
  dateLabel: 'mar 24 mar · 20:00',
  location: 'Polideportivo Vicalvaro',
  format: '5v5',
  teamAName: 'Equipo A',
  teamBName: 'Equipo B',
  teamA: ['Cristian', 'Zack', 'Javi Psicologo'],
  teamB: ['Manoli', 'Kova Ceuta', 'Marco Vicalvaro'],
  ballBringers: [] as string[],
};

describe('buildTeamsMessage', () => {
  it('heads the message with the date, place and format', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).toContain('mar 24 mar · 20:00');
    expect(msg).toContain('Polideportivo Vicalvaro');
    expect(msg).toContain('5v5');
  });

  it('lists both teams under their own names', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).toContain('Equipo A');
    expect(msg).toContain('Equipo B');
    expect(msg).toContain('• Cristian');
    expect(msg).toContain('• Manoli');
  });

  it('uses the team names it is given', () => {
    const msg = buildTeamsMessage({ ...base, teamAName: 'Equipo Cristian', teamBName: 'Equipo Manoli' });
    expect(msg).toContain('Equipo Cristian');
    expect(msg).toContain('Equipo Manoli');
  });

  it('names who is bringing a ball', () => {
    const msg = buildTeamsMessage({ ...base, ballBringers: ['Zack'] });
    expect(msg).toContain('Balón: Zack');
  });

  it('lists several ball bringers together', () => {
    const msg = buildTeamsMessage({ ...base, ballBringers: ['Zack', 'Manoli'] });
    expect(msg).toContain('Balón: Zack, Manoli');
  });

  it('leaves the ball line out when nobody is bringing one', () => {
    expect(buildTeamsMessage(base)).not.toContain('Balón');
  });

  it('keeps a team heading even when a side is empty', () => {
    const msg = buildTeamsMessage({ ...base, teamB: [] });
    expect(msg).toContain('Equipo B');
  });
});

describe('formatTeamsDate', () => {
  it('formats in Spanish with the time', () => {
    // Midday UTC so the calendar day is stable across timezones.
    expect(formatTeamsDate('2026-07-25T12:00:00Z')).toMatch(/^sáb 25 jul · \d{2}:\d{2}$/);
  });
});
