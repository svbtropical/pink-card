/**
 * Promote a user to admin (and mark them verified so they can log in even
 * without email delivery configured).
 *
 * After `npm run build`:   node dist/scripts/make-admin.js you@email.com
 * Or in dev:               npx tsx src/scripts/make-admin.ts you@email.com
 *
 * Note: the very first user to register is auto-promoted to admin, so you may
 * not need this — it's here for promoting additional admins or fixing an
 * account that registered after someone else.
 */
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { emailMatches } from '../lib/email.js';

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: make-admin <email>');
    process.exit(1);
  }

  const [updated] = await db
    .update(users)
    .set({ role: 'admin', emailVerified: true })
    .where(emailMatches(email))
    .returning();

  if (!updated) {
    console.error(`No user found with email: ${email}`);
    process.exit(1);
  }

  console.log(`${email} is now an admin (and marked verified).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
