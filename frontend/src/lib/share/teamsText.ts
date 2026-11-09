import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

const CLUB = 'GMadrid Fútbol Sala';

/**
 * The symbols that head each line of the message.
 *
 * These reached WhatsApp as U+FFFD for a while, which looked like an encoding
 * fault here but was not: the wa.me shortlink strips emoji in its redirect.
 * See whatsapp.ts -- the share link goes straight to api.whatsapp.com now.
 */
const BALL = '⚽'; // soccer ball
const CLOCK = '🕐'; // clock face one o'clock
const PIN = '📍'; // round pushpin
const BULLET = '•';
const MIDDOT = '·';

// The two sides are told apart on the pitch by kit. A circle each carries
// that without a wordy label eating the heading.
const KIT_A = '🔴'; // large red circle
const KIT_B = '⚪'; // medium white circle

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
