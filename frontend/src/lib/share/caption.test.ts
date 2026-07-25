import { describe, it, expect } from 'vitest';
import { buildCaption } from './caption';
import type { StoryCardProps } from './storyData';

const props: StoryCardProps = {
  scoreHome: 6, scoreAway: 2, teamHome: 'Equipo Aitor', teamAway: 'Equipo Julián',
  format: '5v5', dateLabel: '25 JUL 2026', typeLabel: 'Partido', mvpName: 'Aitor',
};

describe('buildCaption', () => {
  it('includes score, MVP, format and hashtags', () => {
    expect(buildCaption(props)).toBe(
      'Equipo Aitor 6–2 Equipo Julián ⚽\nMVP: Aitor · 5v5 · Fútbol Sala\n#PinkCard #GMadridFutbolSala'
    );
  });
  it('omits the MVP segment when there is no MVP', () => {
    expect(buildCaption({ ...props, mvpName: null })).toBe(
      'Equipo Aitor 6–2 Equipo Julián ⚽\n5v5 · Fútbol Sala\n#PinkCard #GMadridFutbolSala'
    );
  });
});
