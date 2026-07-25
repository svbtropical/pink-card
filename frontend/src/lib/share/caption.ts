import type { StoryCardProps } from './storyData';

export function buildCaption(p: StoryCardProps): string {
  const meta = [p.mvpName ? `MVP: ${p.mvpName}` : null, p.format, 'Fútbol Sala']
    .filter(Boolean)
    .join(' · ');
  return [
    `${p.teamHome} ${p.scoreHome}–${p.scoreAway} ${p.teamAway} ⚽`,
    meta,
    '#PinkCard #GMadridFutbolSala',
  ].join('\n');
}
