import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

export interface TeamsMessageInput {
  dateLabel: string;
  location: string;
  format: string;
  teamAName: string;
  teamBName: string;
  teamA: string[];
  teamB: string[];
  ballBringers: string[];
}

/** "sáb 25 jul · 20:00" -- short enough to sit in a chat header line. */
export function formatTeamsDate(iso: string): string {
  return format(parseISO(iso), "EEE d MMM '·' HH:mm", { locale: es });
}

function teamBlock(name: string, emoji: string, players: string[]): string {
  // The heading stays even for an empty side, so a half-built line-up still
  // reads as a line-up rather than as a missing team.
  return [`${emoji} ${name}`, ...players.map((p) => `• ${p}`)].join('\n');
}

/**
 * The line-up as a plain WhatsApp message. Text rather than an image so it
 * stays readable, quotable and searchable in the group chat -- and because
 * WhatsApp drops the text when a share carries a file alongside it.
 */
export function buildTeamsMessage(input: TeamsMessageInput): string {
  const sections = [
    `⚽ EQUIPOS — ${input.dateLabel}\n${input.location} · ${input.format}`,
    teamBlock(input.teamAName, '🔴', input.teamA),
    teamBlock(input.teamBName, '⚪', input.teamB),
  ];

  if (input.ballBringers.length > 0) {
    sections.push(`⚽ Balón: ${input.ballBringers.join(', ')}`);
  }

  return sections.join('\n\n');
}
