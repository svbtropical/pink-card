/**
 * What a team is called: its captain's name when one is set, otherwise the
 * plain side label.
 *
 * Shared so the team view, the WhatsApp share, the score entry and the story
 * card cannot drift apart -- each of them used to spell this out for itself.
 */
export function teamLabel(captainName: string | null | undefined, fallback: string): string {
  const name = captainName?.trim();
  return name ? `Equipo ${name}` : `Equipo ${fallback}`;
}
