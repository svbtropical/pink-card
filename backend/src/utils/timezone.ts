/**
 * The club's local timezone. Recurring-schedule times ("20:45") are wall-clock
 * times in this zone, matching what an admin types in the UI.
 */
export const APP_TIMEZONE = 'Europe/Madrid';

/**
 * Offset (ms) between the given zone and UTC at a specific instant.
 * Positive when the zone is ahead of UTC (e.g. +2h for Madrid in summer).
 */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const at: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') at[p.type] = p.value;

  const asIfUtc = Date.UTC(
    Number(at.year),
    Number(at.month) - 1,
    Number(at.day),
    Number(at.hour) % 24, // Intl can render midnight as "24"
    Number(at.minute),
    Number(at.second),
  );
  return asIfUtc - instant.getTime();
}

/**
 * Convert a wall-clock date/time in `timeZone` to the matching UTC instant.
 *
 * e.g. 2026-07-28 20:45 in Europe/Madrid (CEST, +2) -> 2026-07-28T18:45:00Z
 *
 * Handles DST because the offset is resolved at the actual instant; the second
 * pass corrects the guess when the first estimate lands on the other side of a
 * DST boundary.
 */
export function zonedWallClockToUtc(
  year: number,
  monthIndex: number,
  day: number,
  hours: number,
  minutes: number,
  timeZone: string = APP_TIMEZONE,
): Date {
  const guess = Date.UTC(year, monthIndex, day, hours, minutes, 0, 0);
  let utc = guess - zoneOffsetMs(new Date(guess), timeZone);
  utc = guess - zoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}
