import { createHash } from 'crypto';

/**
 * Build a Gravatar image URL for an email address.
 *
 * Resolution order for the returned image:
 *   1. the email's Gravatar, if one is set;
 *   2. `fallbackUrl` if provided (via Gravatar's `d=` parameter) — e.g. a
 *      Google profile photo;
 *   3. otherwise a 404, so the UI falls back to the user's initials (see the
 *      Avatar component).
 *
 * The hash is md5 of the trimmed, lower-cased email (Gravatar's standard
 * scheme); the URL is stable and always reflects the user's current Gravatar.
 */
export function gravatarUrl(email: string, fallbackUrl?: string | null, size = 200): string {
  const hash = createHash('md5')
    .update(email.trim().toLowerCase())
    .digest('hex');
  const d = fallbackUrl ? encodeURIComponent(fallbackUrl) : '404';
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=${d}`;
}
