/**
 * Data-retention job: blank the free-text `reason` of sanctions older than 365
 * days. The level and points (needed for the disciplinary point count) and
 * the dates are left untouched -- only the written reason is scrubbed.
 *
 * After `npm run build`:   node dist/scripts/purge-old-sanction-reasons.js
 * Or in dev:               npx tsx src/scripts/purge-old-sanction-reasons.ts
 *
 * Intended to run monthly via cron -- see DEPLOY.md.
 */
import { db } from '../db/index.js';
import { sanctions } from '../db/schema.js';
import { and, lt, ne, sql } from 'drizzle-orm';

const RETENTION_REASON = 'Motivo eliminado por política de retención';

async function main() {
  const updated = await db
    .update(sanctions)
    .set({ reason: RETENTION_REASON })
    .where(
      and(
        lt(sanctions.createdAt, sql`datetime('now', '-365 days')`),
        ne(sanctions.reason, RETENTION_REASON)
      )
    )
    .returning();

  console.log(`Purged the reason on ${updated.length} sanction(s) older than 365 days.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
