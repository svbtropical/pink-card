import { app } from './app.js';
import { env } from './config/env.js';
import { startScheduler } from './services/scheduler.js';
import { db } from './db/index.js';
import { backfillCaptains } from './services/captains.js';

app.listen(env.PORT, async () => {
  console.log(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
  startScheduler();

  // Games whose teams were drawn before captains existed have none, and would
  // show "Equipo A"/"Equipo B" forever otherwise. Idempotent, so this costs a
  // single query on every boot after the first.
  try {
    const backfilled = await backfillCaptains(db);
    if (backfilled > 0) {
      console.log(`Backfilled captains for ${backfilled} game(s).`);
    }
  } catch (err) {
    // Never let a backfill stop the server from coming up.
    console.error('Captain backfill failed:', err);
  }
});
