import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

const CLUB = 'GMadrid Fútbol Sala';

// The two sides are told apart on the pitch by kit. A circle each carries
// that without a wordy label eating the heading.
const KIT_A = '🔴';
const KIT_B = '⚪';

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

/** "sáb 25 jul · 20:00" -- short enough to sit in a chat header line. */
export function formatTeamsDate(iso: string): string {
  return format(parseISO(iso), "EEE d MMM '·' HH:mm", { locale: es });
}

function teamBlock(name: string, kit: string, players: string[]): string {
  // The heading stays even for an empty side, so a half-built line-up still
  // reads as a line-up rather than as a missing team.
  return [`${kit} ${name}`, ...players.map((p) => `• ${p}`)].join('\n');
}

/**
 * The line-up as a plain WhatsApp message. Text rather than an image so it
 * stays readable, quotable and searchable in the group chat -- and because
 * WhatsApp drops the text when a share carries a file alongside it.
 */
export function buildTeamsMessage(input: TeamsMessageInput): string {
  const header = [
    `⚽ ${input.categoryLabel} ${CLUB}`,
    `🕐 ${input.dateLabel}`,
    `📍 ${input.location} · ${input.format}`,
  ].join('\n');

  return [
    header,
    teamBlock(input.teamAName, KIT_A, input.teamA),
    teamBlock(input.teamBName, KIT_B, input.teamB),
  ].join('\n\n');
}
