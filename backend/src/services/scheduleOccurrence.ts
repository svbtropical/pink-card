import { APP_TIMEZONE, zonedWallClockToUtc } from '../utils/timezone.js';

/** Hour (in APP_TIMEZONE) on the day before a game at which it opens for signups. */
export const OPEN_HOUR = 11;

export interface Occurrence {
  /** Kickoff instant. */
  gameDate: Date;
  /** Instant the game becomes joinable: OPEN_HOUR local, the day before. */
  opensAt: Date;
}

/**
 * The calendar date, in `timeZone`, that `instant` falls on.
 * Returned as plain numbers so the caller can do date arithmetic without
 * being dragged back into the host machine's timezone.
 */
function localCalendarDate(
  instant: Date,
  timeZone: string,
): { year: number; monthIndex: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(instant);

  const at: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') at[p.type] = p.value;

  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return {
    year: Number(at.year),
    monthIndex: Number(at.month) - 1,
    day: Number(at.day),
    weekday: WEEKDAYS.indexOf(at.weekday as string),
  };
}

/**
 * The next occurrence of `schedule.dayOfWeek` strictly after today, where
 * "today" is evaluated in APP_TIMEZONE. If today IS that weekday, rolls to
 * next week (matching the previous scheduler behaviour).
 */
export function nextOccurrence(
  schedule: { dayOfWeek: number; time: string },
  now: Date,
): Occurrence {
  const today = localCalendarDate(now, APP_TIMEZONE);

  let daysUntil = schedule.dayOfWeek - today.weekday;
  if (daysUntil <= 0) daysUntil += 7;

  // Do the day arithmetic in a UTC calendar to sidestep host-timezone drift,
  // then hand the resulting Y/M/D back as a wall-clock date.
  const gameCalendar = new Date(Date.UTC(today.year, today.monthIndex, today.day));
  gameCalendar.setUTCDate(gameCalendar.getUTCDate() + daysUntil);

  const openCalendar = new Date(gameCalendar);
  openCalendar.setUTCDate(openCalendar.getUTCDate() - 1);

  const [hours, minutes] = schedule.time.split(':').map(Number);

  const gameDate = zonedWallClockToUtc(
    gameCalendar.getUTCFullYear(),
    gameCalendar.getUTCMonth(),
    gameCalendar.getUTCDate(),
    hours as number,
    minutes as number,
  );

  const opensAt = zonedWallClockToUtc(
    openCalendar.getUTCFullYear(),
    openCalendar.getUTCMonth(),
    openCalendar.getUTCDate(),
    OPEN_HOUR,
    0,
  );

  return { gameDate, opensAt };
}
