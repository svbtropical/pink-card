import { describe, it, expect } from 'vitest';
import { buildTeamsMessage, formatTeamsDate } from './teamsText';

const base = {
  categoryLabel: 'Entrenamiento',
  dateLabel: 'mar 24 mar · 20:00',
  location: 'Polideportivo Vicalvaro',
  format: '5v5',
  teamAName: 'Equipo Cristian',
  teamBName: 'Equipo Manoli',
  teamA: ['Cristian', 'Zack', 'Javi Psicologo'],
  teamB: ['Manoli', 'Kova Ceuta', 'Marco Vicalvaro'],
};

describe('buildTeamsMessage', () => {
  it('opens with the kind of game and the club', () => {
    expect(buildTeamsMessage(base).split('\n')[0]).toBe('⚽ Entrenamiento GMadrid Fútbol Sala');
  });

  it('says Partido for a match', () => {
    const msg = buildTeamsMessage({ ...base, categoryLabel: 'Partido' });
    expect(msg.split('\n')[0]).toBe('⚽ Partido GMadrid Fútbol Sala');
  });

  it('puts the date on its own line behind a clock', () => {
    expect(buildTeamsMessage(base)).toContain('🕐 mar 24 mar · 20:00');
  });

  it('gives the place behind a pin, with the format', () => {
    expect(buildTeamsMessage(base)).toContain('📍 Polideportivo Vicalvaro · 5v5');
  });

  it('marks the first team as the dark kit with a coloured circle', () => {
    expect(buildTeamsMessage(base)).toContain('🔴 Equipo Cristian');
  });

  it('marks the second team as the light kit with a white circle', () => {
    expect(buildTeamsMessage(base)).toContain('⚪ Equipo Manoli');
  });

  it('spells out no kit wording, the circles carry it', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).not.toContain('Camiseta');
  });

  it('lists each side under its own heading', () => {
    const msg = buildTeamsMessage(base);
    expect(msg).toContain('• Cristian');
    expect(msg).toContain('• Manoli');
  });

  it('keeps the players with their own team', () => {
    const msg = buildTeamsMessage(base);
    const darkAt = msg.indexOf('🔴');
    const lightAt = msg.indexOf('⚪');
    expect(msg.indexOf('• Zack')).toBeGreaterThan(darkAt);
    expect(msg.indexOf('• Zack')).toBeLessThan(lightAt);
    expect(msg.indexOf('• Kova Ceuta')).toBeGreaterThan(lightAt);
  });

  it('keeps a team heading even when a side is empty', () => {
    expect(buildTeamsMessage({ ...base, teamB: [] })).toContain('⚪ Equipo Manoli');
  });

  it('falls back to the plain side name when there is no captain', () => {
    const msg = buildTeamsMessage({ ...base, teamAName: 'Equipo A' });
    expect(msg).toContain('🔴 Equipo A');
  });
});

describe('formatTeamsDate', () => {
  it('formats in Spanish with the time', () => {
    expect(formatTeamsDate('2026-07-25T12:00:00Z')).toMatch(/^sáb 25 jul · \d{2}:\d{2}$/);
  });
});
