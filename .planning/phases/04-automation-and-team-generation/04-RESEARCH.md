# Phase 4: Automation and Team Generation - Research

**Researched:** 2026-03-22
**Domain:** Recurring scheduling, team generation algorithms, admin-only data security
**Confidence:** HIGH

## Summary

Phase 4 adds two distinct feature areas to the existing app: (1) recurring training schedule automation that auto-creates game calls, and (2) team generation with a hidden skill tier system. Both build on well-established patterns already in the codebase -- Drizzle ORM with SQLite, Express admin middleware, Svelte 5 runes, and the existing game creation flow.

The scheduling mechanism is straightforward: a startup-check + setInterval approach avoids external dependencies since the app is a single-instance SQLite-backed server. The team generation algorithm is a simple greedy balanced partition problem for small N (10-22 players typical). The hidden tier system requires careful API-level filtering to ensure tier data never leaks to non-admin users.

**Primary recommendation:** Use in-process scheduling with setInterval (hourly check), add a `team` column to `gamePlayers`, add a `tier` column to `users`, and create a `recurringSchedules` table. No new npm dependencies needed -- `date-fns` (already installed) handles all date math.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Single recurring rule per team (one schedule: day, time, location, format)
- Category always "training" for recurring games
- Game auto-created the day before at 9:00 AM
- Auto-created game triggers existing NOTF-01 new game email
- Simple on/off toggle (no skip-specific-date)
- Admin-only schedule panel/card at top of games page
- "Generar Equipos" button on game detail page (admin-only)
- Dropdown: "Aleatorio" (random) and "Equilibrado (por nivel)" (balanced)
- Teams displayed as two columns (Equipo A / Equipo B)
- All players see generated teams; only admins see generate/regenerate button
- Teams replace single roster list once generated; admin can regenerate (no history)
- Admin can manually swap players between teams after generation
- 3 tiers: 1 (lower), 2 (mid), 3 (higher); default tier: 2
- Dedicated admin-only page for tier management with star rating selectors
- Tier data NEVER in any API response to non-admin users
- Balanced split: equal mean tier rating between teams (not sum)
- Algorithm: shuffle then distribute to minimize mean tier difference; randomized
- Odd player counts: uneven split allowed (e.g., 6v5)
- Random mode: pure random split, also handles odd numbers

### Claude's Discretion
- Exact scheduling mechanism (cron job, setTimeout, startup check, etc.)
- Team assignment data model (new table or columns on gamePlayers)
- Swap UI implementation details (drag-and-drop, tap-to-select, etc.)
- Loading states and error handling
- Admin tier management page layout details
- Algorithm implementation specifics (greedy, brute-force for small N, etc.)

### Deferred Ideas (OUT OF SCOPE)
None -- discussion stayed within phase scope
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| GAME-07 | Admin can configure recurring training schedule (day, time, location, format) | New `recurringSchedules` table, admin CRUD endpoints, schedule panel UI on games page |
| GAME-08 | Recurring schedule auto-creates game calls the day before in the morning | In-process scheduler (setInterval + startup check) using `date-fns` for date math, reuses existing game creation + notification flow |
| TEAM-01 | Admin can randomly generate two teams from confirmed roster | `team` column on `gamePlayers`, Fisher-Yates shuffle + split, new POST endpoint |
| TEAM-02 | Admin can assign skill tiers to players (hidden from non-admins) | `tier` column on `users` table (default 2), admin-only GET/PUT endpoints with `isAdmin` middleware |
| TEAM-03 | Admin can generate balanced teams using hidden tier data | Greedy balanced partition algorithm minimizing mean tier difference, same endpoint with mode param |
| TEAM-04 | Tier information never visible to non-admin players in any UI or API response | Middleware-level tier stripping on all user-facing endpoints, admin-only tier endpoints |
</phase_requirements>

## Standard Stack

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| date-fns | ^4.1.0 | Date math for scheduling (nextDay, setHours, addDays) | Already in project deps |
| drizzle-orm | ^0.45.1 | Schema migration for new columns/tables | Already in project |
| zod | ^4.3.6 | Request body validation for new endpoints | Already in project |
| express | ^5.2.1 | Route handlers with isAdmin middleware | Already in project |

### No New Dependencies Needed
The scheduling system uses native `setInterval` + startup check. The team generation algorithm is ~30 lines of pure TypeScript. `date-fns` already provides `nextDay`, `setHours`, `setMinutes`, `isBefore`, `addDays` for all date calculations needed.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| setInterval scheduler | node-cron | Adds dependency for a single daily check; overkill for this use case |
| `team` column on gamePlayers | Separate `teamAssignments` table | Extra join complexity for no benefit; column is simpler |
| Greedy balanced partition | Brute-force optimal partition | For N<=22, greedy with random shuffle is fast and produces good results; brute-force is O(2^n) and unnecessary |

## Architecture Patterns

### Recommended Project Structure
```
backend/src/
  db/schema.ts           # Add recurringSchedules table, tier column, team column
  routes/schedule.ts     # CRUD for recurring schedule (admin-only)
  routes/teams.ts        # Team generation + swap endpoints
  routes/admin.ts        # Extend with tier management endpoints
  services/scheduler.ts  # In-process scheduler: startup check + setInterval
  services/teams.ts      # Team generation algorithms (random + balanced)

frontend/src/
  routes/games/+page.svelte       # Add admin schedule panel at top
  routes/games/[id]/+page.svelte  # Add team generation UI for admins
  routes/admin/tiers/+page.svelte # New admin-only tier management page
  lib/components/TeamDisplay.svelte     # Two-column team display
  lib/components/SchedulePanel.svelte   # Admin schedule config card
  lib/components/TierManager.svelte     # Star rating tier assignment
```

### Pattern 1: In-Process Scheduler
**What:** A service module that runs a periodic check (every 60 minutes) to determine if a game needs to be auto-created based on the recurring schedule configuration.
**When to use:** Single-instance apps with SQLite (no distributed coordination needed).
**Example:**
```typescript
// backend/src/services/scheduler.ts
import { db } from '../db/index.js';
import { recurringSchedules, games } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { nextDay, setHours, setMinutes, isBefore, startOfDay, addDays } from 'date-fns';
import { notifyNewGame } from './notifications.js';

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export function startScheduler(): void {
  // Run immediately on startup (catches missed jobs during downtime)
  checkAndCreateGames().catch(console.error);
  // Then check hourly
  setInterval(() => {
    checkAndCreateGames().catch(console.error);
  }, CHECK_INTERVAL_MS);
}

async function checkAndCreateGames(): Promise<void> {
  const [schedule] = await db.select().from(recurringSchedules).where(eq(recurringSchedules.active, true));
  if (!schedule) return;

  const now = new Date();
  // Calculate: what's the next game day? If today is the day before, create it.
  // "Day before at 9:00" logic:
  // 1. Find the next occurrence of schedule.dayOfWeek
  // 2. Subtract 1 day = creation day
  // 3. If creation day is today and it's >= 9:00 and no game exists for that date, create
  // ... (implementation details)
}
```

### Pattern 2: Tier-Stripped API Responses
**What:** All user-facing endpoints that return user data must strip the `tier` field for non-admin requests. Admin endpoints explicitly include it.
**When to use:** Any endpoint that returns user objects or lists.
**Example:**
```typescript
// Utility function used across routes
function stripTierForNonAdmin(users: any[], isAdmin: boolean) {
  if (isAdmin) return users;
  return users.map(({ tier, ...rest }) => rest);
}

// In game detail route - when returning confirmedPlayers
const players = await getConfirmedPlayers(gameId);
const safeResponse = {
  ...gameData,
  confirmedPlayers: stripTierForNonAdmin(players, req.user?.role === 'admin'),
};
```

### Pattern 3: Balanced Team Generation (Greedy with Randomization)
**What:** Shuffle players, sort by tier descending, then alternate assignment to minimize mean tier difference.
**When to use:** For "Equilibrado (por nivel)" mode.
**Example:**
```typescript
// backend/src/services/teams.ts
interface PlayerWithTier { id: number; tier: number; }

export function generateBalancedTeams(players: PlayerWithTier[]): [PlayerWithTier[], PlayerWithTier[]] {
  // Fisher-Yates shuffle for randomness
  const shuffled = [...players];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // Sort by tier descending (strongest first)
  shuffled.sort((a, b) => b.tier - a.tier);

  const teamA: PlayerWithTier[] = [];
  const teamB: PlayerWithTier[] = [];

  for (const player of shuffled) {
    const sumA = teamA.reduce((s, p) => s + p.tier, 0);
    const sumB = teamB.reduce((s, p) => s + p.tier, 0);
    const meanA = teamA.length ? sumA / teamA.length : 0;
    const meanB = teamB.length ? sumB / teamB.length : 0;

    // Assign to team with lower mean, or smaller team if means are equal
    if (meanA <= meanB || (meanA === meanB && teamA.length <= teamB.length)) {
      teamA.push(player);
    } else {
      teamB.push(player);
    }
  }

  return [teamA, teamB];
}

export function generateRandomTeams(playerIds: number[]): [number[], number[]] {
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const mid = Math.ceil(shuffled.length / 2);
  return [shuffled.slice(0, mid), shuffled.slice(mid)];
}
```

### Anti-Patterns to Avoid
- **Leaking tier data in existing endpoints:** The `GET /api/games/:id` endpoint already returns `confirmedPlayers` with user info. After adding `tier` to users table, ensure it is NEVER included in those select queries for non-admin routes. Use explicit column selection (not `select(*)`) everywhere.
- **Stateful scheduler:** Do not store "last checked" in memory. Instead, check idempotently: "does a game already exist for the target date?" This survives server restarts.
- **Complex cron expression storage:** The schedule has a fixed creation time (9:00 AM day before). Store only dayOfWeek, time, location, format -- not a cron expression.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Day-of-week date math | Manual day arithmetic | `date-fns` nextDay/addDays/setHours | Timezone and edge case handling |
| Cron expression parsing | Custom parser | None needed -- use simple dayOfWeek integer | The schedule is fixed pattern, not arbitrary cron |
| Shuffle algorithm | Math.random sort hack | Fisher-Yates shuffle | `[].sort(() => Math.random() - 0.5)` is biased |

## Common Pitfalls

### Pitfall 1: Duplicate Game Creation on Restart
**What goes wrong:** Server restarts, scheduler runs startup check, creates a duplicate game for a date that already has one.
**Why it happens:** No idempotency check.
**How to avoid:** Before creating, query: "Does an upcoming game exist with this date, location, and format that was auto-created?" Add an `autoCreated` boolean column to games (or check by `createdBy` = system user ID).
**Warning signs:** Multiple identical games appearing for the same training day.

### Pitfall 2: Tier Data Leaking in API Responses
**What goes wrong:** After adding `tier` column to `users`, existing endpoints that do `select()` from users start including tier data in responses to all users.
**Why it happens:** Drizzle's `select()` returns all columns by default.
**How to avoid:** Audit EVERY endpoint that returns user data. Use explicit column selection: `{ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl }`. Create a reusable `publicUserFields` object.
**Warning signs:** Tier numbers appearing in browser Network tab for non-admin users.

### Pitfall 3: Team Generation on Empty/Insufficient Roster
**What goes wrong:** Admin clicks "Generar Equipos" when only 1-2 players confirmed.
**Why it happens:** No minimum check before generation.
**How to avoid:** Backend validates: at least 4 confirmed players to generate teams. Frontend disables button with tooltip when < 4 confirmed.
**Warning signs:** Teams with 0 or 1 player.

### Pitfall 4: Scheduler Drift / Timezone Issues
**What goes wrong:** Game auto-created at wrong time or wrong day due to server timezone vs user timezone mismatch.
**Why it happens:** `new Date()` uses server timezone; schedule intent is in user's local timezone.
**How to avoid:** Store and compute all times in the same timezone. Since this is a single-group app for a specific friend group, assume server time = group's timezone. Document this assumption. Alternatively, store timezone in schedule config.
**Warning signs:** Games appearing for wrong dates.

### Pitfall 5: Team Assignments Lost on Re-generation
**What goes wrong:** Data integrity issue if team column values are stale.
**Why it happens:** Admin regenerates teams but old values remain for players who left.
**How to avoid:** Clear all team assignments for the game before writing new ones. Use a transaction: clear team column for all gamePlayers of this game, then set new values.

## Code Examples

### Schema Additions
```typescript
// New table: recurringSchedules
export const recurringSchedules = sqliteTable('recurring_schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dayOfWeek: integer('day_of_week').notNull(), // 0=Sun, 1=Mon, ..., 6=Sat
  time: text('time').notNull(), // "HH:mm" format e.g. "20:00"
  location: text('location').notNull(),
  format: text('format', { enum: ['5v5', '7v7', '11v11'] }).notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdBy: integer('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
});

// Add to users table: tier column
// Migration: ALTER TABLE users ADD COLUMN tier INTEGER NOT NULL DEFAULT 2

// Add to gamePlayers table: team column
// Migration: ALTER TABLE game_players ADD COLUMN team TEXT
// Values: 'A', 'B', or NULL (not yet assigned)
```

### Schedule CRUD Endpoint Pattern
```typescript
// POST /api/schedule (admin-only) - create or update the single schedule
scheduleRouter.put('/', isAdmin, isVerified, validate(scheduleSchema), async (req, res) => {
  const { dayOfWeek, time, location, format, active } = req.body;
  // Upsert: delete existing + insert new (only 1 schedule allowed)
  await db.delete(recurringSchedules);
  const [schedule] = await db.insert(recurringSchedules).values({
    dayOfWeek, time, location, format, active,
    createdBy: req.user!.id,
  }).returning();
  res.json(schedule);
});
```

### Team Generation Endpoint Pattern
```typescript
// POST /api/games/:id/teams (admin-only)
teamsRouter.post('/:id/teams', isAdmin, isVerified, async (req, res) => {
  const gameId = parseInt(req.params.id, 10);
  const { mode } = req.body; // 'random' | 'balanced'

  // Get confirmed players
  const confirmed = await db.select({
    userId: gamePlayers.userId,
    tier: users.tier,
  })
    .from(gamePlayers)
    .innerJoin(users, eq(gamePlayers.userId, users.id))
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));

  if (confirmed.length < 4) {
    return res.status(400).json({ message: 'Se necesitan al menos 4 jugadores' });
  }

  let teamA: number[], teamB: number[];
  if (mode === 'balanced') {
    const [a, b] = generateBalancedTeams(confirmed.map(p => ({ id: p.userId, tier: p.tier })));
    teamA = a.map(p => p.id);
    teamB = b.map(p => p.id);
  } else {
    [teamA, teamB] = generateRandomTeams(confirmed.map(p => p.userId));
  }

  // Clear existing team assignments, then set new ones
  await db.update(gamePlayers).set({ team: null }).where(eq(gamePlayers.gameId, gameId));
  for (const id of teamA) {
    await db.update(gamePlayers).set({ team: 'A' }).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, id)));
  }
  for (const id of teamB) {
    await db.update(gamePlayers).set({ team: 'B' }).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, id)));
  }

  res.json({ teamA, teamB });
});
```

### Swap Endpoint Pattern
```typescript
// POST /api/games/:id/teams/swap (admin-only)
teamsRouter.post('/:id/teams/swap', isAdmin, isVerified, async (req, res) => {
  const gameId = parseInt(req.params.id, 10);
  const { playerIdA, playerIdB } = req.body; // Two players to swap

  // Get current team assignments
  const [playerA] = await db.select({ team: gamePlayers.team })
    .from(gamePlayers).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, playerIdA)));
  const [playerB] = await db.select({ team: gamePlayers.team })
    .from(gamePlayers).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, playerIdB)));

  if (!playerA?.team || !playerB?.team) {
    return res.status(400).json({ message: 'Both players must be assigned to a team' });
  }

  // Swap
  await db.update(gamePlayers).set({ team: playerB.team }).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, playerIdA)));
  await db.update(gamePlayers).set({ team: playerA.team }).where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, playerIdB)));

  res.json({ success: true });
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| External cron daemon | In-process scheduling for simple apps | Always for single-instance | No ops overhead, restarts self-heal |
| Separate team assignment table | Column on existing junction table | N/A - design choice | Simpler queries, no extra joins |
| ELO/visible ratings | Hidden admin-only tiers | Project requirement | No social friction in friend group |

## Open Questions

1. **System user for auto-created games**
   - What we know: Auto-created games need a `createdBy` value. The existing game creation flow requires a user ID.
   - What's unclear: Should we use the admin who configured the schedule as `createdBy`, or create a system user?
   - Recommendation: Use the `createdBy` from the recurring schedule (the admin who set it up). This is simpler and avoids a system user. The `notifyNewGame` function excludes the creator from notification -- this is acceptable since the admin knows they set up the schedule.

2. **Auto-created game maxPlayers default**
   - What we know: Regular game creation requires maxPlayers. The recurring schedule stores format.
   - What's unclear: Should maxPlayers be configurable in the schedule or derived from format?
   - Recommendation: Derive from format defaults (5v5=12, 7v7=16, 11v11=24) -- keeps the schedule config lightweight. Admin can always edit the auto-created game to adjust.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 2.1.9 |
| Config file | `backend/vitest.config.ts` |
| Quick run command | `cd backend && npx vitest run --reporter=verbose` |
| Full suite command | `cd backend && npx vitest run` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| GAME-07 | Schedule CRUD (create, read, update, toggle) | unit | `cd backend && npx vitest run src/__tests__/schedule.test.ts -x` | Wave 0 |
| GAME-08 | Auto-creation logic (date calc, idempotency, notification trigger) | unit | `cd backend && npx vitest run src/__tests__/scheduler.test.ts -x` | Wave 0 |
| TEAM-01 | Random team generation from confirmed roster | unit | `cd backend && npx vitest run src/__tests__/teams.test.ts -x` | Wave 0 |
| TEAM-02 | Tier assignment (CRUD, default value) | unit | `cd backend && npx vitest run src/__tests__/tiers.test.ts -x` | Wave 0 |
| TEAM-03 | Balanced team generation (mean tier equality) | unit | `cd backend && npx vitest run src/__tests__/teams.test.ts -x` | Wave 0 |
| TEAM-04 | Tier data never in non-admin API responses | unit | `cd backend && npx vitest run src/__tests__/tiers.test.ts -x` | Wave 0 |

### Sampling Rate
- **Per task commit:** `cd backend && npx vitest run --reporter=verbose`
- **Per wave merge:** `cd backend && npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `src/__tests__/schedule.test.ts` -- covers GAME-07 (schedule CRUD)
- [ ] `src/__tests__/scheduler.test.ts` -- covers GAME-08 (auto-creation logic)
- [ ] `src/__tests__/teams.test.ts` -- covers TEAM-01, TEAM-03 (generation algorithms + endpoints)
- [ ] `src/__tests__/tiers.test.ts` -- covers TEAM-02, TEAM-04 (tier management + security filtering)

## Sources

### Primary (HIGH confidence)
- Existing codebase analysis: schema.ts, games.ts, admin.ts, notifications.ts, middleware/auth.ts
- Existing test infrastructure: `backend/src/__tests__/*.test.ts` with Vitest + supertest + proxy-based DB mocks

### Secondary (MEDIUM confidence)
- [date-fns documentation](https://date-fns.org/) -- nextDay, setHours, addDays functions verified
- [node-cron npm](https://www.npmjs.com/package/node-cron) -- evaluated but NOT recommended (overkill)
- [Node.js Timers documentation](https://nodejs.org/api/timers.html) -- setInterval behavior confirmed

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - no new dependencies, all patterns established in codebase
- Architecture: HIGH - extends existing patterns (admin routes, Drizzle schema, Svelte 5 runes)
- Pitfalls: HIGH - based on direct codebase analysis of existing endpoints and data flow
- Scheduling: HIGH - simple setInterval with startup check, well-understood pattern
- Algorithm: HIGH - greedy partition is textbook; verified correct for small N

**Research date:** 2026-03-22
**Valid until:** 2026-04-22 (stable -- no fast-moving dependencies)
