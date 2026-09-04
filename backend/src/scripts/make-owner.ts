/**
 * Promote a user to owner -- the super-admin who can grant and revoke admin.
 *
 * After `npm run build`:   node dist/scripts/make-owner.js you@email.com
 * Or in dev:               npx tsx src/scripts/make-owner.ts you@email.com
 *
 * IMPORTANT: deploy the backend that understands the 'owner' role BEFORE
 * running this. Older builds compare role === 'admin' exactly, so an 'owner'
 * row against an old build locks you out of the admin pages until you either
 * deploy the new code or set the column back to 'admin'.
 */
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { emailMatches } from '../lib/email.js';

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: make-owner <email>');
    process.exit(1);
  }

  const [updated] = await db
    .update(users)
    .set({ role: 'owner', emailVerified: true })
    .where(emailMatches(email))
    .returning();

  if (!updated) {
    console.error(`No user found with email: ${email}`);
    process.exit(1);
  }

  console.log(`${email} is now the owner (and marked verified).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
