/**
 * List every registered account, and flag likely duplicates.
 *
 * After `npm run build`:   node dist/scripts/list-users.js
 * Or in dev:               npx tsx src/scripts/list-users.ts
 *
 * Needs no sqlite3 CLI -- it reads the same database the app uses, via the
 * DATABASE_PATH in backend/.env.
 *
 * The duplicate checks exist because two accounts can belong to one person
 * without them ever typing two addresses:
 *   - Capitalisation: the users_email_unique index is case-SENSITIVE, so
 *     John@gmail.com and john@gmail.com are two legal rows.
 *   - Gmail treats dots and +tags as noise: john.doe@gmail.com,
 *     johndoe@gmail.com and johndoe+futbol@gmail.com are one mailbox to the
 *     user but three distinct strings here.
 * These are REPORTED, never merged automatically: game_players, player_goals
 * and mvp_votes all reference user ids, so merging is a decision with history
 * attached to it.
 */
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { asc } from 'drizzle-orm';

/** Gmail-style comparison key: lowercase, drop +tag, drop dots in the local part. */
function mailboxKey(email: string): string {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf('@');
  if (at === -1) return lower;
  let local = lower.slice(0, at);
  const domain = lower.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus !== -1) local = local.slice(0, plus);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replaceAll('.', '');
  }
  return `${local}@${domain}`;
}

function group<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const bucket = out.get(k);
    if (bucket) bucket.push(row);
    else out.set(k, [row]);
  }
  return out;
}

async function main() {
  const all = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      role: users.role,
      emailVerified: users.emailVerified,
      googleId: users.googleId,
      passwordHash: users.passwordHash,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.id));

  const pad = (s: string, n: number) => s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n);
  console.log(`\n${all.length} account(s)\n`);
  console.log(pad('id', 5) + pad('name', 22) + pad('email', 34) + pad('role', 8) + pad('signin', 14) + 'created');
  console.log('-'.repeat(100));

  for (const u of all) {
    const methods = [
      u.passwordHash ? 'password' : null,
      u.googleId ? 'google' : null,
    ].filter(Boolean).join('+') || 'none';
    console.log(
      pad(String(u.id), 5) +
      pad(u.displayName ?? '', 22) +
      pad(u.email, 34) +
      pad(u.role + (u.emailVerified ? '' : ' (!)'), 8) +
      pad(methods, 14) +
      String(u.createdAt ?? '').slice(0, 10)
    );
  }

  const report = (title: string, groups: Map<string, typeof all>) => {
    const dupes = [...groups.entries()].filter(([, rows]) => rows.length > 1);
    if (dupes.length === 0) return false;
    console.log(`\n${title}`);
    for (const [key, rows] of dupes) {
      console.log(`  ${key}`);
      for (const r of rows) {
        const methods = [r.passwordHash ? 'password' : null, r.googleId ? 'google' : null]
          .filter(Boolean).join('+') || 'none';
        console.log(`    id=${r.id}  ${r.email}  (${r.displayName}, ${methods})`);
      }
    }
    return true;
  };

  let found = false;
  found = report('SAME ADDRESS, DIFFERENT CAPITALISATION:',
    group(all, (u) => u.email.trim().toLowerCase())) || found;
  found = report('SAME MAILBOX (gmail dots / +tags ignored):',
    group(all, (u) => mailboxKey(u.email))) || found;
  found = report('SAME DISPLAY NAME:',
    group(all, (u) => (u.displayName ?? '').trim().toLowerCase())) || found;

  if (!found) {
    console.log('\nNo duplicate accounts detected.');
  } else {
    console.log('\nNothing was changed. Merging accounts means moving game_players,');
    console.log('player_goals and mvp_votes to the surviving id before deleting the other.');
  }

  console.log('');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
