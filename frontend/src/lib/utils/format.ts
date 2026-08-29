import { format, parseISO } from 'date-fns';

/**
 * Format a game date string as "Thu, Mar 13 - 8:00 PM"
 */
export function formatGameDate(date: string): string {
  const parsed = parseISO(date);
  return format(parsed, "EEE, MMM d '-' h:mm a");
}

/**
 * Get the minimum number of players required for a game format.
 * 5v5 = 10 players, 7v7 = 14, 11v11 = 22
 */
export function getMinPlayers(gameFormat: string): number {
  switch (gameFormat) {
    case '5v5': return 10;
    case '7v7': return 14;
    case '11v11': return 22;
    default: return 10;
  }
}

/**
 * Display format label: "5v5", "7v7", "11v11"
 */
export function formatFormat(gameFormat: string): string {
  return gameFormat;
}

/**
 * Display category with appropriate label
 */
export function formatCategory(cat: string): string {
  switch (cat) {
    case 'training': return 'Entrenamiento';
    case 'match': return 'Partido';
    default: return cat;
  }
}

/**
 * Format a short date for history cards: "Mar 13, 2026"
 */
export function formatShortDate(date: string): string {
  const parsed = parseISO(date);
  return format(parsed, 'MMM d, yyyy');
}
