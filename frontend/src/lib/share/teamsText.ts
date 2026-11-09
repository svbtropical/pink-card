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
const BALL = '⚽';
const CLOCK = '🕐';
const PIN = '📍';
const BULLET = '•';
const MIDDOT = '·';

// The two sides are told apart on the pitch by kit. A circle each carries
// that without a wordy label eating the heading.
const KIT_A = '🔴';
const KIT_B = '⚪';

export interface TeamMember {
  id: number;
  displayName: string;
}

export interface TeamsMessageInput {
  /** "Entrenamiento" or "Partido" -- whichever this game is. */
  categoryLabel: string;
  dateLabel: string;
  location: string;
  format: string;
  teamAName: string;
  teamBName: string;
  teamA: TeamMember[];
  teamB: TeamMember[];
  /** Keyed on id, not name: this squad has two players called Elias. */
  captainAId: number | null;
  captainBId: number | null;
  ballBringers: string[];
  gameUrl: string | null;
}

/** "Sábado 25 jul, 20:00" -- the weekday spelled out and capitalised. */
export function formatTeamsDate(iso: string): string {
  const label = format(parseISO(iso), 'EEEE d MMM, HH:mm', { locale: es });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function teamBlock(
  name: string,
  kit: string,
  players: TeamMember[],
  captainId: number | null
): string {
  const captain = players.find((p) => p.id === captainId);
  const ordered = captain ? [captain, ...players.filter((p) => p.id !== captain.id)] : players;

  const lines = ordered.map(
    (p) => `${BULLET} ${p.displayName}${p.id === captain?.id ? ' (C)' : ''}`
  );

  // The heading stays even for an empty side, so a half-built line-up still
  // reads as a line-up rather than as a missing team.
  return [`*${kit} ${name}*`, ...lines].join('\n');
}

function ballLine(bringers: string[]): string | null {
  if (bringers.length === 0) return null;
  const label = bringers.length === 1 ? 'Balón' : 'Balones';
  return `*${label}:* ${bringers.join(', ')}`;
}

/**
 * The line-up as a plain WhatsApp message. Text rather than an image so it
 * stays readable, quotable and searchable in the group chat. The asterisks
 * are WhatsApp's own bold markup.
 */
export function buildTeamsMessage(input: TeamsMessageInput): string {
  const header = [
    `${BALL} *${input.categoryLabel} ${MIDDOT} ${CLUB}*`,
    `${CLOCK} ${input.dateLabel}`,
    `${PIN} ${input.location} ${MIDDOT} ${input.format}`,
  ].join('\n');

  // The URL sits alone on its line with nothing before it: clients are
  // fussier about auto-linking one that follows an emoji.
  const footer = [ballLine(input.ballBringers), input.gameUrl]
    .filter(Boolean)
    .join('\n');

  return [
    header,
    teamBlock(input.teamAName, KIT_A, input.teamA, input.captainAId),
    teamBlock(input.teamBName, KIT_B, input.teamB, input.captainBId),
    ...(footer ? [footer] : []),
  ].join('\n\n');
}
