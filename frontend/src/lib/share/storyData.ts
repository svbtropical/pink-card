import type { Game } from '$lib/api/client';

export interface StoryCardProps {
  scoreHome: number;
  scoreAway: number;
  teamHome: string;
  teamAway: string;
  format: string;
  dateLabel: string;
  mvpName: string | null;
}

const MONTHS = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

export function formatStoryDate(iso: string): string {
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function canShareResult(game: Game): boolean {
  return (
    game.category === 'match' &&
    game.status === 'completed' &&
    game.scoreHome != null &&
    game.scoreAway != null
  );
}

function teamName(captain: string | null | undefined, fallback: string): string {
  const c = captain?.trim();
  return c ? `Equipo ${c}` : `Equipo ${fallback}`;
}

export function toStoryCardProps(game: Game): StoryCardProps {
  return {
    scoreHome: game.scoreHome as number,
    scoreAway: game.scoreAway as number,
    teamHome: teamName(game.captainHomeName, 'Local'),
    teamAway: teamName(game.captainAwayName, 'Visitante'),
    format: game.format,
    dateLabel: formatStoryDate(game.date),
    mvpName: game.mvpWinnerName?.trim() || null,
  };
}
