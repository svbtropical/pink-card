export const POINTS = { small: 1, medium: 3, severe: 6 } as const;
export const THRESHOLD = 3;
export const GAMES_BAN = 2;
export const SEVERE_BAN_DAYS = 30;

export type SanctionLevel = keyof typeof POINTS;

export function pointsFor(level: SanctionLevel): number {
  return POINTS[level];
}

export function sumPoints(items: { points: number }[]): number {
  return items.reduce((acc, i) => acc + i.points, 0);
}

export function reachesThreshold(activePointsTotal: number): boolean {
  return activePointsTotal >= THRESHOLD;
}

// Formats to the same "YYYY-MM-DD HH:mm:ss" shape SQLite's datetime('now') produces.
export function banEndDate(startISO: string, days: number = SEVERE_BAN_DAYS): string {
  const start = new Date(startISO.replace(' ', 'T') + 'Z');
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return end.toISOString().replace('T', ' ').slice(0, 19);
}

export function gamesRemaining(gamesRequired: number, completedSince: number): number {
  return Math.max(0, gamesRequired - completedSince);
}
