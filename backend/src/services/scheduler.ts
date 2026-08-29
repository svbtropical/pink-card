import { db } from '../db/index.js';
import { recurringSchedules, games } from '../db/schema.js';
import { eq, and } from 'drizzle-orm';
import { notifyNewGame } from './notifications.js';
import { zonedWallClockToUtc } from '../utils/timezone.js';

const HOUR_MS = 60 * 60 * 1000;
const CHECK_INTERVAL_MS = HOUR_MS; // Check every 60 minutes

/**
 * Derive maxPlayers from game format.
 */
function getMaxPlayersForFormat(format: string): number {
  switch (format) {
    case '5v5': return 12;
    case '7v7': return 16;
    case '11v11': return 24;
    default: return 12;
  }
}

/**
 * Get the next occurrence of a given day of week (0=Sun..6=Sat)
 * relative to the provided date. If today IS that day, returns today + 7.
 */
function getNextDayOfWeek(from: Date, targetDay: number): Date {
  const currentDay = from.getUTCDay();
  let daysUntil = targetDay - currentDay;
  if (daysUntil <= 0) {
    daysUntil += 7;
  }
  const next = new Date(from);
  next.setUTCDate(next.getUTCDate() + daysUntil);
  return next;
}

/**
 * Check for active schedules and auto-create games the day before the scheduled day.
 * Exported for direct testing (no timers needed in tests).
 */
export async function checkAndCreateGames(): Promise<void> {
  try {
    // 1. Get all active schedules
    const schedules = await db
      .select()
      .from(recurringSchedules)
      .where(eq(recurringSchedules.active, true));

    if (schedules.length === 0) return;

    const now = new Date();
    const currentHourUTC = now.getUTCHours();

    // 2. Only proceed if hour >= 9 (UTC)
    if (currentHourUTC < 9) return;

    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    // 3. Process each active schedule independently
    for (const schedule of schedules) {
      try {
        await processSchedule(schedule, now, todayUTC);
      } catch (err) {
        console.error(`[SCHEDULER] Error processing schedule #${schedule.id}:`, err);
      }
    }
  } catch (error) {
    console.error('[SCHEDULER] Error checking/creating games:', error);
  }
}

async function processSchedule(
  schedule: typeof recurringSchedules.$inferSelect,
  now: Date,
  todayUTC: Date
): Promise<void> {
  // 1. Calculate the next occurrence of the scheduled day
  const nextGameDay = getNextDayOfWeek(now, schedule.dayOfWeek);

  // 2. Check if today is the day before the game day
  const gameDayUTC = new Date(Date.UTC(nextGameDay.getUTCFullYear(), nextGameDay.getUTCMonth(), nextGameDay.getUTCDate()));
  const dayBeforeGame = new Date(gameDayUTC);
  dayBeforeGame.setUTCDate(dayBeforeGame.getUTCDate() - 1);

  if (todayUTC.getTime() !== dayBeforeGame.getTime()) return;

  // 3. Build target game date/time. schedule.time ("HH:mm") is a wall-clock
  // time in the club's timezone — the same thing an admin types into the
  // manual game form — so convert it to the matching UTC instant rather than
  // treating it as UTC (which shifted every recurring game by 1-2h).
  const [hours, minutes] = schedule.time.split(':').map(Number);
  const targetDate = zonedWallClockToUtc(
    gameDayUTC.getUTCFullYear(),
    gameDayUTC.getUTCMonth(),
    gameDayUTC.getUTCDate(),
    hours,
    minutes,
  );
  const targetDateISO = targetDate.toISOString();

  // 4. Idempotency check: look for existing game on same day with same attributes
  const startOfGameDay = gameDayUTC.toISOString();
  const endOfGameDay = new Date(gameDayUTC);
  endOfGameDay.setUTCDate(endOfGameDay.getUTCDate() + 1);
  const endOfGameDayISO = endOfGameDay.toISOString();

  const existingGames = await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.location, schedule.location),
        eq(games.format, schedule.format),
        eq(games.category, 'training')
      )
    );

  // Filter in JS for date range (SQLite text comparison)
  const alreadyExists = existingGames.some((g: any) =>
    g.date >= startOfGameDay && g.date < endOfGameDayISO
  );

  if (alreadyExists) return;

  // 5. Create the game
  const maxPlayers = getMaxPlayersForFormat(schedule.format);
  const [newGame] = await db.insert(games).values({
    createdBy: schedule.createdBy,
    date: targetDateISO,
    location: schedule.location,
    format: schedule.format,
    category: 'training',
    maxPlayers,
    status: 'upcoming',
  }).returning();

  // 6. Notify (fire-and-forget)
  notifyNewGame(newGame, schedule.createdBy).catch((err: Error) =>
    console.error('[SCHEDULER] Failed to send notification:', err)
  );

  console.log(`[SCHEDULER] Auto-created game #${newGame.id} for ${targetDateISO} (schedule #${schedule.id})`);
}

/**
 * Start the scheduler: run immediately, then every CHECK_INTERVAL_MS.
 */
let intervalHandle: ReturnType<typeof setInterval> | null = null;

export function startScheduler(): void {
  console.log('[SCHEDULER] Starting auto-game creation scheduler (check every 60min)');
  checkAndCreateGames();
  intervalHandle = setInterval(checkAndCreateGames, CHECK_INTERVAL_MS);
}

export function stopScheduler(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
