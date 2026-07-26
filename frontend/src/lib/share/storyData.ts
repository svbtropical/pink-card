import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Game } from '$lib/api/client';

export interface StoryCardProps {
  scoreHome: number;
  scoreAway: number;
  teamHome: string;
  teamAway: string;
  format: string;
  dateLabel: string;
  typeLabel: string;
  mvpName: string | null;
}

export function formatStoryDate(iso: string): string {
  return format(parseISO(iso), 'dd MMM yyyy', { locale: es }).replace(/\./g, '').toUpperCase();
}

// Shareable when a game (match OR training) has a final score and isn't cancelled.
// Notes:
// - We do NOT require category === 'match': trainings in this app also carry a
//   score/teams/MVP (the post-game sections are gated on "not cancelled", not
//   category), so a scored training is shareable with the same result card.
// - We do NOT require status === 'completed': the app treats any past-dated game as
//   "finished" (see isPast in games/[id]/+page.svelte), and seeded/historic games
//   can carry a score while their status is still 'upcoming' (status only flips to
//   'completed' on a stats mutation). The score is the real "has a result" signal.
export function canShareResult(game: Game): boolean {
  return (
    game.status !== 'cancelled' &&
    game.scoreHome != null &&
    game.scoreAway != null
  );
}

function teamName(captain: string | null | undefined, fallback: string): string {
  const c = captain?.trim();
  return c ? `Equipo ${c}` : `Equipo ${fallback}`;
}

function categoryLabel(category: Game['category']): string {
  return category === 'training' ? 'Entrenamiento' : 'Partido';
}

// Resolve the MVP name to show on the card. We take it from the game's stats
// (stats.mvpWinners), NOT game.mvpWinnerName — the single-game detail endpoint
// doesn't populate mvpWinnerName (only the list endpoint does). stats.mvpWinners
// already holds every candidate tied at the top vote count, so on a draw we pick
// one at random.
export function pickMvpName(mvpWinners: { displayName: string }[]): string | null {
  if (mvpWinners.length === 0) return null;
  const idx = Math.floor(Math.random() * mvpWinners.length);
  return mvpWinners[idx].displayName;
}

export function toStoryCardProps(game: Game, mvpName: string | null): StoryCardProps {
  return {
    scoreHome: game.scoreHome as number,
    scoreAway: game.scoreAway as number,
    teamHome: teamName(game.captainHomeName, 'Local'),
    teamAway: teamName(game.captainAwayName, 'Visitante'),
    format: game.format,
    dateLabel: formatStoryDate(game.date),
    typeLabel: categoryLabel(game.category),
    mvpName: mvpName?.trim() || null,
  };
}
