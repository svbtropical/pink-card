/**
 * One-time backfill: name captains for games whose teams were generated
 * before captains existed. Safe to run repeatedly — it only touches games
 * that have team assignments and are missing a captain.
 *
 * The server also runs this on startup, so a deploy backfills by itself.
 * This script is here for running it by hand against a database.
 *
 * Run with:  npx tsx src/scripts/backfill-captains.ts
 */
import { db } from '../db/index.js';
import { backfillCaptains } from '../services/captains.js';

async function main() {
  const updated = await backfillCaptains(db);
  console.log(`Backfilled captains for ${updated} game(s).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
