import { sql, type SQL } from 'drizzle-orm';
import { users } from '../db/schema.js';

/**
 * Canonical form of an email address for storage and comparison.
 *
 * Only case and surrounding whitespace are normalized. Gmail's dot-insensitivity
 * and `+tag` suffixes are deliberately NOT stripped: they are conventions of
 * particular providers, and collapsing them for every domain would merge
 * accounts that are genuinely distinct. Addresses that differ only by dots or
 * tags are surfaced by `scripts/list-users.ts` for a human to judge.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * A case-insensitive WHERE clause for looking a user up by email.
 *
 * The `users_email_unique` index uses SQLite's default BINARY collation, so
 * rows created before emails were normalized may be stored in any casing --
 * `John@gmail.com` and `john@gmail.com` are two legal rows. Comparing on
 * `lower()` on both sides finds those legacy rows, which matters because
 * Google sign-in looks accounts up by email: an exact-match miss there silently
 * creates a SECOND account for someone who believes they used one address.
 */
export function emailMatches(email: string): SQL {
  return sql`lower(${users.email}) = ${normalizeEmail(email)}`;
}
