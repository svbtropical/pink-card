import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

const CLUB = 'GMadrid F\u00FAtbol Sala';

/**
 * Every symbol is written as a code-point escape rather than as the character
 * itself, which keeps this file pure ASCII.
 *
 * Written literally, the emoji kept arriving in WhatsApp as U+FFFD while the
 * accented text beside them came through intact -- and no file on disk, in
 * the build output or served by the dev server ever contained a damaged byte.
 * Whatever was eating them sat somewhere this code cannot see, so the fix is
 * to stop shipping bytes that anything could decode wrongly.
 */
const BALL = '\u26BD'; // soccer ball
const CLOCK = '\u{1F550}'; // clock face one o'clock
const PIN = '\u{1F4CD}'; // round pushpin
const BULLET = '\u2022';
const MIDDOT = '\u00B7';

// The two sides are told apart on the pitch by kit. A circle each carries
// that without a wordy label eating the heading.
const KIT_A = '\u{1F534}'; // large red circle
const KIT_B = '\u26AA'; // medium white circle

export interface TeamsMessageInput {
  /** "Entrenamiento" or "Partido" -- whichever this game is. */
  categoryLabel: string;
  dateLabel: string;
  location: string;
  format: string;
  teamAName: string;
  teamBName: string;
  teamA: string[];
  teamB: string[];
}

/** "sab 25 jul - 20:00" in Spanish, short enough for a chat header line. */
export function formatTeamsDate(iso: string): string {
  return format(parseISO(iso), `EEE d MMM '${MIDDOT}' HH:mm`, { locale: es });
}

function teamBlock(name: string, kit: string, players: string[]): string {
  // The heading stays even for an empty side, so a half-built line-up still
  // reads as a line-up rather than as a missing team.
  return [`${kit} ${name}`, ...players.map((p) => `${BULLET} ${p}`)].join('\n');
}

/**
 * The line-up as a plain WhatsApp message. Text rather than an image so it
 * stays readable, quotable and searchable in the group chat.
 */
export function buildTeamsMessage(input: TeamsMessageInput): string {
  const header = [
    `${BALL} ${input.categoryLabel} ${CLUB}`,
    `${CLOCK} ${input.dateLabel}`,
    `${PIN} ${input.location} ${MIDDOT} ${input.format}`,
  ].join('\n');

  return [
    header,
    teamBlock(input.teamAName, KIT_A, input.teamA),
    teamBlock(input.teamBName, KIT_B, input.teamB),
  ].join('\n\n');
}
