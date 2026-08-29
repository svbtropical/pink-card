import { db } from '../db/index.js';
import { recurringSchedules, games } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { notifyNewGame } from './notifications.js';
import { nextOccurrence } from './scheduleOccurrence.js';
import { gameExistsForOccurrence } from './scheduledGames.js';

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

    // 2. Process each active schedule independently
    for (const schedule of schedules) {
      try {
        await processSchedule(schedule, now);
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
): Promise<void> {
  // 1. When is the next occurrence, and when does it open for signups?
  const { gameDate, opensAt } = nextOccurrence(schedule, now);

  // 2. Not open yet -> nothing to do.
  if (now.getTime() < opensAt.getTime()) return;

  const targetDateISO = gameDate.toISOString();

  // 4. Idempotency: bail if this occurrence's game already exists.
  if (await gameExistsForOccurrence(schedule, gameDate)) return;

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
