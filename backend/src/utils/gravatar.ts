import { createHash } from 'crypto';

/**
 * Build a Gravatar image URL for an email address.
 *
 * Uses `d=404` so that when the address has no Gravatar set, the request
 * 404s and the UI can fall back to the user's initials (see the Avatar
 * component). The hash is md5 of the trimmed, lower-cased email — Gravatar's
 * standard scheme — and the URL is stable, so it always reflects whatever
 * image the user currently has set.
 */
export function gravatarUrl(email: string, size = 200): string {
  const hash = createHash('md5')
    .update(email.trim().toLowerCase())
    .digest('hex');
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=404`;
}
