/**
 * One-time backfill: give every user without an avatar their email's Gravatar
 * URL. Safe to run repeatedly — it only touches rows where avatar_url is null.
 *
 * Run with:  npx tsx src/scripts/backfill-avatars.ts
 */
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { gravatarUrl } from '../utils/gravatar.js';

async function main() {
  const rows = await db
    .select({ id: users.id, email: users.email, avatarUrl: users.avatarUrl })
    .from(users);

  let updated = 0;
  for (const u of rows) {
    if (!u.avatarUrl) {
      await db.update(users).set({ avatarUrl: gravatarUrl(u.email) }).where(eq(users.id, u.id));
      updated++;
    }
  }

  console.log(`Backfilled Gravatar for ${updated} user(s) of ${rows.length} total.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
