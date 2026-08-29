import { db } from '../db/index.js';
import { games } from '../db/schema.js';
import { and, eq } from 'drizzle-orm';

/**
 * Has the game for this occurrence already been created?
 *
 * Sole owner of this question — both the scheduler (to stay idempotent) and
 * the /schedule/next endpoint (to avoid showing a preview beside the real
 * card) call this. If the two ever disagreed, a training would appear twice.
 *
 * Date comparison is done in JS: game dates are stored as ISO text in SQLite,
 * so a range query would be a string comparison anyway.
 */
export async function gameExistsForOccurrence(
  schedule: { location: string; format: typeof games.$inferSelect['format'] },
  gameDate: Date,
): Promise<boolean> {
  const dayStart = new Date(Date.UTC(
    gameDate.getUTCFullYear(),
    gameDate.getUTCMonth(),
    gameDate.getUTCDate(),
  ));
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  const candidates = await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.location, schedule.location),
        eq(games.format, schedule.format),
        eq(games.category, 'training'),
      )
    );

  const startISO = dayStart.toISOString();
  const endISO = dayEnd.toISOString();

  return candidates.some((g: typeof games.$inferSelect) => g.date >= startISO && g.date < endISO);
}
