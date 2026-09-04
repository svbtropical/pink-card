# Jugadores Player Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the admin-only Sanciones tab with a Jugadores tab visible to everyone, where each player has a page showing public stats, admin-only sanctions, and owner-only promote controls.

**Architecture:** The three stat aggregations currently duplicated inside `routes/rankings.ts` are extracted into `services/playerStats.ts`, parameterised by season and optionally by player. Both `/api/rankings` and a new `/api/players/:id/stats` endpoint call that service, so a profile can never disagree with the leaderboard. The frontend gains `/players` and `/players/[id]`, and the sanctions editing UI is extracted from the admin page into a reusable component before that page is deleted.

**Tech Stack:** Express 5, Drizzle ORM (libsql/SQLite), Vitest + Supertest, SvelteKit 2 with Svelte 5 runes, Tailwind CSS 4.

**Spec:** `docs/superpowers/specs/2026-09-03-players-tab-design.md`

## Global Constraints

- **UI copy is Spanish.** Route paths stay English (`/players`), nav labels are Spanish (`Jugadores`).
- **Svelte 5 runes only** — `$state`, `$derived`, `$props`, `$effect`. No Svelte 4 stores in new components.
- **Tailwind with explicit `dark:` variants** on every colour utility, matching existing components.
- **Ratings (`technique`, `stamina`, `positioning`) must never appear on any player page**, for any permission tier. They stay on `/admin/ratings`.
- **Promotion is owner-only.** Never relax `POST /api/admin/promote/:userId` or `/demote/:userId` from `isOwner`.
- **No database migrations.** This work adds no columns and no tables.
- **Commit messages must not include a `Co-Authored-By` trailer.**
- `GET /api/rankings` response shape must not change: `{ gamesPlayed, topScorers, mostMvps }`.

---

## Prerequisite

**`feat/owner-role` must be merged (or checked out) before starting.** This plan depends on
it throughout and will not compile without it:

- `isOwner` middleware and `hasAdminAccess` (`backend/src/middleware/auth.ts`)
- `POST /api/admin/promote/:userId` and `/demote/:userId` behind `isOwner`
- `GET /api/admin/users` and `api.getManagedUsers()`
- The `ManagedUser` type and `authStore.isOwner`, used by Tasks 8 and 9
- The `'owner'` value in the role enum

Verify before Task 1:

```bash
grep -q "isOwner" backend/src/middleware/auth.ts && echo OK || echo "MISSING: merge feat/owner-role first"
```

## File Structure

**Created:**
- `backend/src/__tests__/helpers/testDb.ts` — real in-memory SQLite harness
- `backend/src/services/playerStats.ts` — the three aggregations + per-player totals
- `backend/src/services/playerStats.test.ts` — correctness tests against real SQL
- `backend/src/routes/players.ts` — `GET /api/players`, `GET /api/players/:id/stats`
- `backend/src/__tests__/players.test.ts` — endpoint + permission tests
- `frontend/src/lib/components/SanctionManager.svelte` — per-player sanctions UI
- `frontend/src/routes/players/+page.svelte` — the list
- `frontend/src/routes/players/[id]/+page.svelte` — the detail page

**Modified:**
- `backend/src/routes/rankings.ts` — refactored onto the service
- `backend/src/app.ts` — mount the players router
- `frontend/src/lib/api/client.ts` — new types and methods
- `frontend/src/lib/components/NavBar.svelte` — Sanciones/Administradores out, Jugadores in

**Deleted (last task only):**
- `frontend/src/routes/admin/sanctions/+page.svelte`
- `frontend/src/routes/admin/users/+page.svelte`

---

### Task 1: Real-SQLite test harness + games-played aggregation

The existing `rankings.test.ts` mocks the database by response order, so it asserts wiring rather than SQL. This task introduces the first harness in the repo that runs real SQL, which is what makes refactoring `rankings.ts` safe.

**Files:**
- Create: `backend/src/__tests__/helpers/testDb.ts`
- Create: `backend/src/services/playerStats.ts`
- Test: `backend/src/services/playerStats.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `createTestDb(): Promise<{ db: TestDatabase; client: Client }>`
  - `seedPlayer(db, { id, displayName }): Promise<void>`
  - `seedGame(db, { id, status, date }): Promise<void>`
  - `seedConfirmed(db, { gameId, userId }): Promise<void>`
  - `type SeasonWindow = { startDate: string; endDate: string | null } | null`
  - `type Database = LibSQLDatabase<typeof schema>`
  - `gamesPlayedRows(database, season, userId?): Promise<{ userId: number; displayName: string; avatarUrl: string | null; count: number }[]>`

- [ ] **Step 1: Write the test harness**

Create `backend/src/__tests__/helpers/testDb.ts`:

```typescript
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from '../../db/schema.js';

export type TestDatabase = LibSQLDatabase<typeof schema>;

/**
 * A real SQLite database in memory with the production migrations applied.
 * Unlike the proxy mocks used elsewhere in this suite, queries here actually
 * execute, so aggregation logic is genuinely verified.
 */
export async function createTestDb(): Promise<{ db: TestDatabase; client: Client }> {
  const client = createClient({ url: ':memory:' });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: './src/db/migrations' });
  return { db, client };
}

export async function seedPlayer(
  db: TestDatabase,
  opts: { id: number; displayName: string }
): Promise<void> {
  await db.insert(schema.users).values({
    id: opts.id,
    email: `player${opts.id}@test.local`,
    displayName: opts.displayName,
    emailVerified: true,
  });
}

export async function seedGame(
  db: TestDatabase,
  opts: { id: number; status: 'upcoming' | 'completed' | 'cancelled'; date: string }
): Promise<void> {
  await db.insert(schema.games).values({
    id: opts.id,
    createdBy: 1,
    date: opts.date,
    location: 'Test Pitch',
    format: '5v5',
    category: 'training',
    maxPlayers: 12,
    status: opts.status,
  });
}

export async function seedConfirmed(
  db: TestDatabase,
  opts: { gameId: number; userId: number }
): Promise<void> {
  await db.insert(schema.gamePlayers).values({
    gameId: opts.gameId,
    userId: opts.userId,
    status: 'confirmed',
  });
}
```

- [ ] **Step 2: Verify the harness actually applies migrations**

Create `backend/src/services/playerStats.test.ts` with a single smoke test first:

```typescript
import { describe, it, expect } from 'vitest';
import { createTestDb, seedPlayer } from '../__tests__/helpers/testDb.js';
import { users } from '../db/schema.js';

describe('test harness', () => {
  it('applies migrations and round-trips a row', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0].displayName).toBe('Ana');
    expect(rows[0].role).toBe('player');
  });
});
```

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: PASS. If migrations fail to apply, fix the harness before continuing — every later test depends on it.

- [ ] **Step 3: Write the failing tests for games played**

Append to `backend/src/services/playerStats.test.ts`:

```typescript
import { gamesPlayedRows } from './playerStats.js';
import { seedGame, seedConfirmed } from '../__tests__/helpers/testDb.js';

describe('gamesPlayedRows', () => {
  it('counts only confirmed players in completed games', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-01-20' });
    await seedGame(db, { id: 3, status: 'upcoming', date: '2026-02-01' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });
    await seedConfirmed(db, { gameId: 3, userId: 1 });

    const rows = await gamesPlayedRows(db, null);

    expect(rows).toHaveLength(1);
    expect(Number(rows[0].count)).toBe(2);
  });

  it('restricts to one player when userId is given', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 1, userId: 2 });

    const rows = await gamesPlayedRows(db, null, 2);

    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(2);
    expect(rows[0].displayName).toBe('Bea');
  });

  it('excludes games outside the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });

    const rows = await gamesPlayedRows(db, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(Number(rows[0].count)).toBe(1);
  });

  it('includes everything after startDate when the season is open-ended', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2025-12-01' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedConfirmed(db, { gameId: 2, userId: 1 });

    const rows = await gamesPlayedRows(db, { startDate: '2026-01-01', endDate: null });

    expect(Number(rows[0].count)).toBe(1);
  });
});
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: FAIL — `Failed to load url ./playerStats.js` (the module does not exist yet).

- [ ] **Step 5: Write the minimal implementation**

Create `backend/src/services/playerStats.ts`:

```typescript
import { sql, eq, and, desc, type SQL } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from '../db/schema.js';
import { users, games, gamePlayers } from '../db/schema.js';

export type Database = LibSQLDatabase<typeof schema>;

/** A season's date range. `null` means all time. An open-ended season has endDate null. */
export type SeasonWindow = { startDate: string; endDate: string | null } | null;

/**
 * Date conditions for a season window, returned as an array so callers can
 * spread them into their own condition list. This is what removes the
 * duplicated season/no-season query branches that rankings.ts used to carry.
 */
function seasonConditions(season: SeasonWindow): SQL[] {
  if (!season) return [];
  const conditions: SQL[] = [sql`${games.date} >= ${season.startDate}`];
  if (season.endDate) {
    conditions.push(sql`${games.date} < ${season.endDate}`);
  }
  return conditions;
}

export async function gamesPlayedRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  const conditions: SQL[] = [
    eq(gamePlayers.status, 'confirmed'),
    eq(games.status, 'completed'),
    ...seasonConditions(season),
  ];
  if (userId !== undefined) {
    conditions.push(eq(gamePlayers.userId, userId));
  }

  return database
    .select({
      userId: gamePlayers.userId,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      count: sql<number>`COUNT(*)`.as('count'),
    })
    .from(gamePlayers)
    .innerJoin(users, eq(gamePlayers.userId, users.id))
    .innerJoin(games, eq(gamePlayers.gameId, games.id))
    .where(and(...conditions))
    .groupBy(gamePlayers.userId)
    .orderBy(desc(sql`count`));
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 7: Commit**

```bash
git add backend/src/__tests__/helpers/testDb.ts backend/src/services/playerStats.ts backend/src/services/playerStats.test.ts
git commit -m "feat(stats): add real-SQLite test harness and games-played aggregation"
```

---

### Task 2: Goals and MVP aggregations

**Files:**
- Modify: `backend/src/services/playerStats.ts`
- Modify: `backend/src/__tests__/helpers/testDb.ts`
- Test: `backend/src/services/playerStats.test.ts`

**Interfaces:**
- Consumes: `Database`, `SeasonWindow`, `seasonConditions` from Task 1
- Produces:
  - `seedGoals(db, { gameId, userId, goals }): Promise<void>`
  - `seedMvpVote(db, { gameId, voterId, voteeId }): Promise<void>`
  - `goalsRows(database, season, userId?): Promise<{ userId: number; displayName: string; avatarUrl: string | null; totalGoals: number }[]>`
  - `mvpRows(database, season, userId?): Promise<{ userId: number; displayName: string; avatarUrl: string | null; mvpCount: number }[]>`

**Behaviour note:** the current all-time top-scorers query does **not** filter on `games.status`, so goals recorded against a non-completed game count toward the total. That is existing behaviour and must be preserved — do not add a status condition to `goalsRows`.

- [ ] **Step 1: Add the seed helpers**

Append to `backend/src/__tests__/helpers/testDb.ts`:

```typescript
export async function seedGoals(
  db: TestDatabase,
  opts: { gameId: number; userId: number; goals: number }
): Promise<void> {
  await db.insert(schema.playerGoals).values({
    gameId: opts.gameId,
    userId: opts.userId,
    goals: opts.goals,
  });
}

export async function seedMvpVote(
  db: TestDatabase,
  opts: { gameId: number; voterId: number; voteeId: number }
): Promise<void> {
  await db.insert(schema.mvpVotes).values({
    gameId: opts.gameId,
    voterId: opts.voterId,
    voteeId: opts.voteeId,
  });
}
```

- [ ] **Step 2: Write the failing tests**

Append to `backend/src/services/playerStats.test.ts`:

```typescript
import { goalsRows, mvpRows } from './playerStats.js';
import { seedGoals, seedMvpVote } from '../__tests__/helpers/testDb.js';

describe('goalsRows', () => {
  it('sums goals across games for each player', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-01-20' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 2, userId: 1, goals: 3 });

    const rows = await goalsRows(db, null);

    expect(Number(rows[0].totalGoals)).toBe(5);
  });

  it('restricts to one player when userId is given', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 1, userId: 2, goals: 7 });

    const rows = await goalsRows(db, null, 2);

    expect(rows).toHaveLength(1);
    expect(Number(rows[0].totalGoals)).toBe(7);
  });

  it('excludes goals from games outside the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedGame(db, { id: 2, status: 'completed', date: '2026-06-10' });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 2 });
    await seedGoals(db, { gameId: 2, userId: 1, goals: 3 });

    const rows = await goalsRows(db, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(Number(rows[0].totalGoals)).toBe(2);
  });
});

describe('mvpRows', () => {
  it('counts only the vote winner of each game', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    // Ana gets 2 votes, Bea gets 1 -- only Ana counts.
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null);

    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(1);
    expect(Number(rows[0].mvpCount)).toBe(1);
  });

  it('counts both players when a game ties', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null);

    expect(rows).toHaveLength(2);
  });

  it('restricts to one player without breaking the winner calculation', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedPlayer(db, { id: 3, displayName: 'Cris' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    // Bea loses this game 2-1; filtering by Bea must return no rows, not a win.
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 3, voteeId: 1 });
    await seedMvpVote(db, { gameId: 1, voterId: 1, voteeId: 2 });

    const rows = await mvpRows(db, null, 2);

    expect(rows).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: FAIL — `goalsRows is not a function` and `mvpRows is not a function`.

- [ ] **Step 4: Write the minimal implementation**

Extend the schema import in `backend/src/services/playerStats.ts` to include `playerGoals`, then append:

```typescript
export async function goalsRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  const conditions: SQL[] = [...seasonConditions(season)];
  if (userId !== undefined) {
    conditions.push(eq(playerGoals.userId, userId));
  }

  return database
    .select({
      userId: playerGoals.userId,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
    })
    .from(playerGoals)
    .innerJoin(users, eq(playerGoals.userId, users.id))
    .innerJoin(games, eq(playerGoals.gameId, games.id))
    .where(and(...conditions))
    .groupBy(playerGoals.userId)
    .orderBy(desc(sql`total_goals`));
}

export async function mvpRows(
  database: Database,
  season: SeasonWindow,
  userId?: number
) {
  // The winner of each game is decided inside the subquery, so a userId filter
  // must be applied to the RESULT of that calculation -- filtering votes before
  // the HAVING clause would let a losing player look like a winner.
  const dateFilter = season
    ? sql`WHERE g.date >= ${season.startDate} ${
        season.endDate ? sql`AND g.date < ${season.endDate}` : sql``
      }`
    : sql``;

  const outerConditions: SQL[] = [];
  if (userId !== undefined) {
    outerConditions.push(sql`mvp_games.mvp_winner = ${userId}`);
  }

  return database
    .select({
      userId: sql<number>`mvp_winner`.as('userId'),
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      mvpCount: sql<number>`COUNT(*)`.as('mvp_count'),
    })
    .from(
      sql`(
        SELECT mv.votee_id as mvp_winner, mv.game_id
        FROM mvp_votes mv
        INNER JOIN games g ON g.id = mv.game_id
        ${dateFilter}
        GROUP BY mv.game_id, mv.votee_id
        HAVING COUNT(*) = (
          SELECT MAX(cnt) FROM (
            SELECT COUNT(*) as cnt FROM mvp_votes mv2
            WHERE mv2.game_id = mv.game_id
            GROUP BY mv2.votee_id
          )
        )
      ) as mvp_games`
    )
    .innerJoin(users, sql`${users.id} = mvp_games.mvp_winner`)
    .where(and(...outerConditions))
    .groupBy(sql`mvp_games.mvp_winner`)
    .orderBy(desc(sql`mvp_count`));
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: PASS, 11 tests.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/playerStats.ts backend/src/services/playerStats.test.ts backend/src/__tests__/helpers/testDb.ts
git commit -m "feat(stats): add goals and MVP aggregations to playerStats"
```

---

### Task 3: Per-player totals

**Files:**
- Modify: `backend/src/services/playerStats.ts`
- Test: `backend/src/services/playerStats.test.ts`

**Interfaces:**
- Consumes: `gamesPlayedRows`, `goalsRows`, `mvpRows` from Tasks 1-2
- Produces:
  - `interface PlayerTotals { gamesPlayed: number; goals: number; mvps: number }`
  - `playerTotals(database, userId, season): Promise<PlayerTotals>`

Zero-filling matters here: production has no match data, so the common case is a player with no rows in any of the three queries. The endpoint must return `0`, never `undefined` or `null`.

- [ ] **Step 1: Write the failing tests**

Append to `backend/src/services/playerStats.test.ts`:

```typescript
import { playerTotals } from './playerStats.js';

describe('playerTotals', () => {
  it('returns zeros for a player with no matches', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });

    const totals = await playerTotals(db, 1, null);

    expect(totals).toEqual({ gamesPlayed: 0, goals: 0, mvps: 0 });
  });

  it('combines all three aggregations for one player', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedPlayer(db, { id: 2, displayName: 'Bea' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-01-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 3 });
    await seedMvpVote(db, { gameId: 1, voterId: 2, voteeId: 1 });

    const totals = await playerTotals(db, 1, null);

    expect(totals).toEqual({ gamesPlayed: 1, goals: 3, mvps: 1 });
  });

  it('respects the season window', async () => {
    const { db } = await createTestDb();
    await seedPlayer(db, { id: 1, displayName: 'Ana' });
    await seedGame(db, { id: 1, status: 'completed', date: '2026-06-10' });
    await seedConfirmed(db, { gameId: 1, userId: 1 });
    await seedGoals(db, { gameId: 1, userId: 1, goals: 3 });

    const totals = await playerTotals(db, 1, { startDate: '2026-01-01', endDate: '2026-02-01' });

    expect(totals).toEqual({ gamesPlayed: 0, goals: 0, mvps: 0 });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: FAIL — `playerTotals is not a function`.

- [ ] **Step 3: Write the minimal implementation**

Append to `backend/src/services/playerStats.ts`:

```typescript
export interface PlayerTotals {
  gamesPlayed: number;
  goals: number;
  mvps: number;
}

export async function playerTotals(
  database: Database,
  userId: number,
  season: SeasonWindow
): Promise<PlayerTotals> {
  const [played] = await gamesPlayedRows(database, season, userId);
  const [scored] = await goalsRows(database, season, userId);
  const [mvp] = await mvpRows(database, season, userId);

  return {
    gamesPlayed: Number(played?.count ?? 0),
    goals: Number(scored?.totalGoals ?? 0),
    mvps: Number(mvp?.mvpCount ?? 0),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/services/playerStats.test.ts`
Expected: PASS, 14 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/playerStats.ts backend/src/services/playerStats.test.ts
git commit -m "feat(stats): add playerTotals with zero-filled results"
```

---

### Task 4: Refactor rankings onto the service

This is the only task that touches working production code. Its safety net is the 14 tests from Tasks 1-3 plus the 6 existing `rankings.test.ts` tests, which must stay green **without modification**.

**Files:**
- Modify: `backend/src/routes/rankings.ts:21-180`
- Test: `backend/src/__tests__/rankings.test.ts` (must pass unchanged)

**Interfaces:**
- Consumes: `gamesPlayedRows`, `goalsRows`, `mvpRows` from Tasks 1-2
- Produces: no new interfaces. `GET /api/rankings` keeps returning `{ gamesPlayed, topScorers, mostMvps }`.

- [ ] **Step 1: Record the current behaviour**

Run: `npx vitest run src/__tests__/rankings.test.ts`
Expected: PASS, 6 tests. Note the count — it must be identical after the refactor.

- [ ] **Step 2: Replace the handler body**

In `backend/src/routes/rankings.ts`, inside the `GET /rankings` handler, replace everything between the season lookup and the `res.json(...)` call with:

```typescript
    const gamesPlayed = await gamesPlayedRows(db, seasonFilter);
    const topScorers = await goalsRows(db, seasonFilter);
    const mostMvps = await mvpRows(db, seasonFilter);

    res.json({ gamesPlayed, topScorers, mostMvps });
```

Add the import at the top of the file:

```typescript
import { gamesPlayedRows, goalsRows, mvpRows } from '../services/playerStats.js';
```

Then remove imports that are now unused (`gamePlayers`, `playerGoals`, and any of `and` / `desc` no longer referenced). Leave both `/seasons` handlers untouched.

- [ ] **Step 3: Run the existing tests**

Run: `npx vitest run src/__tests__/rankings.test.ts`
Expected: PASS, 6 tests, unmodified.

If a test fails on response ordering, the mock feeds responses in call order — confirm the three service calls run in the same order as the original queries (games played, then goals, then MVPs). Do **not** edit the test to make it pass.

- [ ] **Step 4: Typecheck and run the whole backend suite**

Run: `npx tsc --noEmit && npx vitest run`
Expected: tsc clean. 7 pre-existing failures in `roster.test.ts`, `notifications.test.ts` and `games.test.ts` are unrelated to this work and were failing before it started — everything else passes.

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/rankings.ts
git commit -m "refactor(rankings): use the shared playerStats service"
```

---

### Task 5: Players endpoints

**Files:**
- Create: `backend/src/routes/players.ts`
- Modify: `backend/src/app.ts` (mount after the rankings router at line 105)
- Test: `backend/src/__tests__/players.test.ts`

**Interfaces:**
- Consumes: `playerTotals`, `SeasonWindow` from Task 3
- Produces:
  - `export const playersRouter`
  - `GET /api/players` → `{ id, displayName, avatarUrl }[]`, guarded by `isAuthenticated, isVerified`
  - `GET /api/players/:id/stats?season=<id|all>` → `{ gamesPlayed, goals, mvps }`, same guards

- [ ] **Step 1: Write the failing tests**

Create `backend/src/__tests__/players.test.ts`. It uses the proxy-mock pattern from `teams.test.ts` for routing and permission behaviour; the SQL itself is already covered by Tasks 1-3.

```typescript
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

let mockDbResponses: any[][] = [];
let responseIndex = 0;

vi.mock('../db/index.js', () => {
  const handler: ProxyHandler<any> = {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      return () => {
        const innerHandler: ProxyHandler<any> = {
          get(_t, innerProp) {
            if (innerProp === 'then') {
              const data = mockDbResponses[responseIndex] ?? [];
              responseIndex++;
              return (resolve: any) => resolve(data);
            }
            return () => new Proxy({}, innerHandler);
          },
        };
        return new Proxy({}, innerHandler);
      };
    },
  };
  return { db: new Proxy({}, handler) };
});

function mockAuth(user: Partial<Express.User> | null) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (user) {
      req.user = user as Express.User;
      (req as any).isAuthenticated = () => true;
    } else {
      (req as any).isAuthenticated = () => false;
    }
    next();
  };
}

const playerUser: Partial<Express.User> = {
  id: 2, email: 'player@test.com', displayName: 'Player', role: 'player',
  emailVerified: true, passwordHash: null, googleId: null, avatarUrl: null,
  createdAt: new Date().toISOString(),
};

describe('Players routes', () => {
  let playersRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/players.js');
    playersRouter = mod.playersRouter;
  });

  beforeEach(() => {
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User> | null) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/players', playersRouter);
    return testApp;
  }

  describe('GET /api/players', () => {
    it('returns the roster to any verified player', async () => {
      mockDbResponses = [[
        { id: 1, displayName: 'Ana', avatarUrl: null },
        { id: 2, displayName: 'Bea', avatarUrl: null },
      ]];

      const res = await request(appFor(playerUser)).get('/api/players');

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0]).toEqual({ id: 1, displayName: 'Ana', avatarUrl: null });
    });

    it('never exposes ratings or email', async () => {
      mockDbResponses = [[{ id: 1, displayName: 'Ana', avatarUrl: null }]];

      const res = await request(appFor(playerUser)).get('/api/players');

      expect(res.body[0]).not.toHaveProperty('technique');
      expect(res.body[0]).not.toHaveProperty('email');
    });

    it('returns 401 when unauthenticated', async () => {
      const res = await request(appFor(null)).get('/api/players');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/players/:id/stats', () => {
    it('returns 400 for a non-numeric id', async () => {
      const res = await request(appFor(playerUser)).get('/api/players/abc/stats');
      expect(res.status).toBe(400);
    });

    it('returns 400 for a non-numeric season', async () => {
      const res = await request(appFor(playerUser)).get('/api/players/1/stats?season=xyz');
      expect(res.status).toBe(400);
    });

    it('returns 401 when unauthenticated', async () => {
      const res = await request(appFor(null)).get('/api/players/1/stats');
      expect(res.status).toBe(401);
    });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/__tests__/players.test.ts`
Expected: FAIL — `Failed to load url ../routes/players.js`.

- [ ] **Step 3: Write the implementation**

Create `backend/src/routes/players.ts`:

```typescript
import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';
import { users, seasons } from '../db/schema.js';
import { eq, asc } from 'drizzle-orm';
import { isAuthenticated, isVerified } from '../middleware/auth.js';
import { playerTotals, type SeasonWindow } from '../services/playerStats.js';

export const playersRouter = Router();

// GET /api/players -- the roster, visible to every verified user.
// Deliberately narrow: no email, no role, and never any rating fields.
playersRouter.get('/', isAuthenticated, isVerified, async (_req: Request, res: Response) => {
  try {
    const roster = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.emailVerified, true))
      .orderBy(asc(users.displayName));

    res.json(roster);
  } catch (err) {
    console.error('Error fetching players:', err);
    res.status(500).json({ message: 'Failed to fetch players' });
  }
});

// GET /api/players/:id/stats?season=<id|all>
playersRouter.get('/:id/stats', isAuthenticated, isVerified, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid player ID' });
    }

    const seasonParam = (req.query.season as string) || 'all';
    let season: SeasonWindow = null;

    if (seasonParam !== 'all') {
      const seasonId = parseInt(seasonParam, 10);
      if (isNaN(seasonId)) {
        return res.status(400).json({ message: 'Invalid season ID' });
      }
      const [found] = await db.select().from(seasons).where(eq(seasons.id, seasonId));
      if (!found) {
        return res.status(404).json({ message: 'Season not found' });
      }
      season = { startDate: found.startDate, endDate: found.endDate };
    }

    const totals = await playerTotals(db, userId, season);
    res.json(totals);
  } catch (err) {
    console.error('Error fetching player stats:', err);
    res.status(500).json({ message: 'Failed to fetch player stats' });
  }
});
```

- [ ] **Step 4: Mount the router**

In `backend/src/app.ts`, add the import beside the other route imports and mount it directly after the rankings router:

```typescript
import { playersRouter } from './routes/players.js';
// ...
app.use('/api/players', playersRouter);
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/__tests__/players.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 6: Commit**

```bash
git add backend/src/routes/players.ts backend/src/app.ts backend/src/__tests__/players.test.ts
git commit -m "feat(players): add roster and per-player stats endpoints"
```

---

### Task 6: Frontend API client

**Files:**
- Modify: `frontend/src/lib/api/client.ts`

**Interfaces:**
- Consumes: the endpoints from Task 5
- Produces:
  - `interface RosterPlayer { id: number; displayName: string; avatarUrl: string | null }`
  - `interface PlayerStats { gamesPlayed: number; goals: number; mvps: number }`
  - `api.getRoster(): Promise<RosterPlayer[]>`
  - `api.getPlayerStats(userId: number, season?: string): Promise<PlayerStats>`
  - `api.getSeasons(): Promise<{ id: number; name: string; startDate: string; endDate: string | null }[]>` (only if missing — see Step 3)

- [ ] **Step 1: Add the types**

Add beside the existing `ManagedUser` interface in `frontend/src/lib/api/client.ts`:

```typescript
export interface RosterPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
}

export interface PlayerStats {
  gamesPlayed: number;
  goals: number;
  mvps: number;
}
```

- [ ] **Step 2: Add the methods**

Add to the `api` object, directly above the `// Sanctions` comment:

```typescript
  // Players
  getRoster: () =>
    apiFetch<RosterPlayer[]>('/players'),

  getPlayerStats: (userId: number, season: string = 'all') =>
    apiFetch<PlayerStats>(`/players/${userId}/stats?season=${encodeURIComponent(season)}`),
```

- [ ] **Step 3: Ensure a seasons method exists**

Run: `grep -n "getSeasons" frontend/src/lib/api/client.ts`

If there is no match, add this beside the new player methods (Task 9's season selector depends on it):

```typescript
  getSeasons: () =>
    apiFetch<{ id: number; name: string; startDate: string; endDate: string | null }[]>('/seasons'),
```

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npm run check`
Expected: 0 errors. Three pre-existing a11y warnings in `games/[id]/+page.svelte` and `settings/+page.svelte` are unrelated.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/api/client.ts
git commit -m "feat(api): add roster and player stats client methods"
```

---

### Task 7: Extract SanctionManager component

The sanctions editing UI currently lives inline in `frontend/src/routes/admin/sanctions/+page.svelte`: the selected-player branch (roughly lines 210-350) plus the two confirmation modals (roughly lines 407-460). Extracting it **while the old page still hosts it** proves the extraction is faithful before anything is deleted.

**Files:**
- Create: `frontend/src/lib/components/SanctionManager.svelte`
- Modify: `frontend/src/routes/admin/sanctions/+page.svelte`

**Interfaces:**
- Consumes: `api.getUserSanctions`, `api.issueSanction`, `api.deleteSanction`, `api.liftBan`
- Produces: `<SanctionManager userId={number} onchange={() => void} />` — `onchange` fires after any mutation so a host can refresh its own summary data.

- [ ] **Step 1: Create the component shell with its own state**

Create `frontend/src/lib/components/SanctionManager.svelte` with this script block. The markup in Step 2 is moved from the existing page, so the state names here deliberately match the ones that page already uses.

```svelte
<script lang="ts">
  import {
    api,
    type SanctionLevel,
    type UserSanctions,
    type SanctionStatus,
  } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let { userId, onchange }: { userId: number; onchange?: () => void } = $props();

  let userSanctions = $state<(UserSanctions & { status: SanctionStatus }) | null>(null);
  let detailLoading = $state(true);

  let issueLevel = $state<SanctionLevel>('small');
  let issueReason = $state('');
  let issueExpulsion = $state(false);
  let issuing = $state(false);

  let deleteTargetId = $state<number | null>(null);
  let liftTargetId = $state<number | null>(null);
  let actionLoading = $state(false);

  const levelLabels: Record<SanctionLevel, string> = {
    small: 'Leve',
    medium: 'Media',
    severe: 'Grave',
  };

  function formatDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  async function load() {
    detailLoading = true;
    try {
      userSanctions = await api.getUserSanctions(userId);
    } catch {
      showToast('No se pudieron cargar las sanciones', 'error');
    } finally {
      detailLoading = false;
    }
  }

  // Reload whenever the component is pointed at a different player.
  $effect(() => {
    userId;
    load();
  });

  async function refreshAfterAction() {
    await load();
    onchange?.();
  }

  async function submitIssue() {
    if (!issueReason.trim()) {
      showToast('Escribe un motivo', 'error');
      return;
    }
    issuing = true;
    try {
      await api.issueSanction(userId, {
        level: issueLevel,
        reason: issueReason.trim(),
        isExpulsion: issueLevel === 'severe' ? issueExpulsion : false,
      });
      issueReason = '';
      issueExpulsion = false;
      issueLevel = 'small';
      showToast('Sanción emitida', 'success');
      await refreshAfterAction();
    } catch {
      showToast('No se pudo emitir la sanción', 'error');
    } finally {
      issuing = false;
    }
  }

  async function confirmDeleteSanction() {
    if (deleteTargetId === null) return;
    actionLoading = true;
    try {
      await api.deleteSanction(deleteTargetId);
      showToast('Sanción eliminada', 'success');
      deleteTargetId = null;
      await refreshAfterAction();
    } catch {
      showToast('No se pudo eliminar la sanción', 'error');
    } finally {
      actionLoading = false;
    }
  }

  async function confirmLiftBan() {
    if (liftTargetId === null) return;
    actionLoading = true;
    try {
      await api.liftBan(liftTargetId);
      showToast('Baneo levantado', 'success');
      liftTargetId = null;
      await refreshAfterAction();
    } catch {
      showToast('No se pudo levantar el baneo', 'error');
    } finally {
      actionLoading = false;
    }
  }
</script>
```

- [ ] **Step 2: Move the markup across unchanged**

Copy these blocks from `frontend/src/routes/admin/sanctions/+page.svelte` into the new component, below the script block, **without rewriting them**:

1. The `{#if detailLoading} ... {:else if userSanctions} ... {/if}` block covering the "Emitir sanción" form, "Historial de sanciones" and "Historial de baneos".
2. Both confirmation modals: the `{#if deleteTargetId !== null}` block and the `{#if liftTargetId !== null}` block.

Then make exactly two adjustments:
- Remove any reference to `selectedPlayer` (the component knows only `userId`); the player's name and header stay behind on the host page.
- Leave every Tailwind class string byte-for-byte identical, so the visual result is unchanged.

- [ ] **Step 3: Host the component from the existing admin page**

In `frontend/src/routes/admin/sanctions/+page.svelte`:

```svelte
import SanctionManager from '$lib/components/SanctionManager.svelte';
```

Replace the markup you moved out with:

```svelte
<SanctionManager userId={selectedPlayer.id} onchange={loadOverview} />
```

Delete the now-unused state and functions from that page: `userSanctions`, `detailLoading`, `issueLevel`, `issueReason`, `issueExpulsion`, `issuing`, `deleteTargetId`, `liftTargetId`, `actionLoading`, `levelLabels`, `formatDate`, `submitIssue`, `confirmDeleteSanction`, `confirmLiftBan`, `refreshAfterAction`.

Keep: `players`, `loading`, `search`, `filtered`, `selectedPlayer`, `selectedBadge`, `selectPlayer`, `backToList`, `statusBadge`, `formatShortDate`, `loadOverview`.

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npm run check`
Expected: 0 errors. If `selectPlayer` still tries to fetch sanctions itself, simplify it to just set `selectedPlayer` — the component loads its own data.

- [ ] **Step 5: Verify the extraction by hand**

With both dev servers running (`cd backend && npm run dev`, `cd frontend && npm run dev`), log in as an admin, open `/admin/sanctions`, select a player, and confirm you can still: issue a sanction, see it in the history, delete it, and see the overview list refresh behind the detail view. The page must behave exactly as before — this is the check that the extraction lost nothing.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/components/SanctionManager.svelte frontend/src/routes/admin/sanctions/+page.svelte
git commit -m "refactor(sanctions): extract SanctionManager component"
```

---

### Task 8: Players list page

**Files:**
- Create: `frontend/src/routes/players/+page.svelte`

**Interfaces:**
- Consumes: `api.getRoster` (Task 6), `api.getManagedUsers`, `api.getSanctionsOverview`, `authStore.isAdmin`, `authStore.isOwner`
- Produces: the `/players` route, linking each row to `/players/{id}`

The roster is public, but role is owner-only and ban state is admin-only. The page loads the public roster for everyone and merges privileged data only when the viewer is entitled to it.

- [ ] **Step 1: Create the page**

Create `frontend/src/routes/players/+page.svelte`:

```svelte
<script lang="ts">
  import { api, type RosterPlayer, type ManagedUser, type SanctionOverviewRow } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { onMount } from 'svelte';

  let players = $state<RosterPlayer[]>([]);
  let roles = $state<Map<number, ManagedUser['role']>>(new Map());
  let banned = $state<Set<number>>(new Set());
  let loading = $state(true);
  let search = $state('');

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
  });

  onMount(async () => {
    try {
      players = await api.getRoster();
    } catch {
      showToast('No se pudieron cargar los jugadores', 'error');
      loading = false;
      return;
    }

    // Ban state is admin-only information; never request it as a plain player.
    if (authStore.isAdmin) {
      try {
        const overview: SanctionOverviewRow[] = await api.getSanctionsOverview();
        banned = new Set(overview.filter(r => r.isBanned || r.isExpelled).map(r => r.id));
      } catch {
        // Non-fatal: the list still works without ban badges.
      }
    }

    // Roles are owner-only information.
    if (authStore.isOwner) {
      try {
        const managed = await api.getManagedUsers();
        roles = new Map(managed.map(u => [u.id, u.role]));
      } catch {
        // Non-fatal: the list still works without role badges.
      }
    }

    loading = false;
  });
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Jugadores</h2>

    <input
      type="text"
      bind:value={search}
      placeholder="Buscar jugador..."
      class="w-full mb-4 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
    />

    {#if loading}
      <div class="space-y-2">
        {#each Array(6) as _}
          <div class="h-16 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse"></div>
        {/each}
      </div>
    {:else if filtered.length === 0}
      <p class="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
        No hay jugadores que coincidan.
      </p>
    {:else}
      <ul class="space-y-2">
        {#each filtered as player (player.id)}
          <li>
            <a
              href="/players/{player.id}"
              class="flex items-center gap-3 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <Avatar
                src={player.avatarUrl}
                name={player.displayName}
                class="w-10 h-10 rounded-full flex-shrink-0 object-cover"
                fallbackClass="w-10 h-10 rounded-full flex-shrink-0 bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-200 flex items-center justify-center text-sm font-medium"
              />

              <span class="min-w-0 flex-1 font-medium text-gray-900 dark:text-gray-100 truncate">
                {player.displayName}
              </span>

              {#if roles.get(player.id) === 'owner'}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Owner</span>
              {:else if roles.get(player.id) === 'admin'}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">Admin</span>
              {/if}

              {#if banned.has(player.id)}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">Baneado</span>
              {/if}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npm run check`
Expected: 0 errors.

- [ ] **Step 3: Verify the tiers by hand**

With the dev servers running, visit `/players` as the owner and confirm role badges appear. Then drop yourself to admin:

```bash
cd backend && npx tsx src/scripts/make-admin.ts elias.gb7@gmail.com
```

Hard-refresh the browser (`authStore` caches the user for the life of the page, so a refresh is required after any role change) and confirm role badges disappear while ban badges remain. Restore owner afterwards:

```bash
cd backend && npx tsx src/scripts/make-owner.ts elias.gb7@gmail.com
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/players/+page.svelte
git commit -m "feat(players): add the Jugadores list page"
```

---

### Task 9: Player detail page

**Files:**
- Create: `frontend/src/routes/players/[id]/+page.svelte`

**Interfaces:**
- Consumes: `api.getRoster`, `api.getPlayerStats`, `api.getSeasons` (Task 6), `api.getManagedUsers`, `api.promoteUser`, `api.demoteUser`, `SanctionManager` (Task 7), `authStore.isAdmin`, `authStore.isOwner`
- Produces: the `/players/[id]` route

Three tiers on one page: public stats, then `{#if authStore.isAdmin}` sanctions, then `{#if authStore.isOwner}` promote/revoke.

- [ ] **Step 1: Create the page**

Create `frontend/src/routes/players/[id]/+page.svelte`:

```svelte
<script lang="ts">
  import { api, type RosterPlayer, type PlayerStats, type ManagedUser } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import SanctionManager from '$lib/components/SanctionManager.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';

  const userId = $derived(parseInt($page.params.id ?? '', 10));

  let player = $state<RosterPlayer | null>(null);
  let stats = $state<PlayerStats | null>(null);
  let seasons = $state<{ id: number; name: string }[]>([]);
  let season = $state('all');
  let role = $state<ManagedUser['role'] | null>(null);
  let loading = $state(true);
  let promoting = $state(false);

  let hasPlayed = $derived(stats !== null && stats.gamesPlayed > 0);

  async function loadStats() {
    try {
      stats = await api.getPlayerStats(userId, season);
    } catch {
      showToast('No se pudieron cargar las estadísticas', 'error');
    }
  }

  onMount(async () => {
    try {
      const roster = await api.getRoster();
      player = roster.find(p => p.id === userId) ?? null;
    } catch {
      showToast('No se pudo cargar el jugador', 'error');
    }

    await loadStats();

    try {
      seasons = await api.getSeasons();
    } catch {
      // Non-fatal: the selector simply will not render.
    }

    if (authStore.isOwner) {
      try {
        const managed = await api.getManagedUsers();
        role = managed.find(u => u.id === userId)?.role ?? null;
      } catch {
        // Non-fatal: promote controls stay hidden.
      }
    }

    loading = false;
  });

  async function changeSeason(next: string) {
    season = next;
    await loadStats();
  }

  async function promote() {
    promoting = true;
    try {
      await api.promoteUser(userId);
      role = 'admin';
      showToast(`${player?.displayName} ya es admin`, 'success');
    } catch {
      showToast('No se pudo dar acceso de admin', 'error');
    } finally {
      promoting = false;
    }
  }

  async function demote() {
    promoting = true;
    try {
      await api.demoteUser(userId);
      role = 'player';
      showToast(`Se retiró el acceso de admin a ${player?.displayName}`, 'success');
    } catch {
      showToast('No se pudo retirar el acceso de admin', 'error');
    } finally {
      promoting = false;
    }
  }
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/players" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    {#if loading}
      <div class="h-20 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse mb-4"></div>
    {:else if !player}
      <p class="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">Jugador no encontrado.</p>
    {:else}
      <div class="flex items-center gap-3 mb-6">
        <Avatar
          src={player.avatarUrl}
          name={player.displayName}
          class="w-14 h-14 rounded-full flex-shrink-0 object-cover"
          fallbackClass="w-14 h-14 rounded-full flex-shrink-0 bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-200 flex items-center justify-center text-lg font-medium"
        />
        <div class="min-w-0">
          <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 truncate">{player.displayName}</h2>
          {#if role === 'owner'}
            <span class="text-xs text-amber-700 dark:text-amber-400">Owner</span>
          {:else if role === 'admin'}
            <span class="text-xs text-gray-500 dark:text-gray-400">Admin</span>
          {/if}
        </div>
      </div>

      <!-- Tier 1: public stats -->
      <section class="mb-6">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100">Estadísticas</h3>
          {#if hasPlayed && seasons.length > 0}
            <select
              value={season}
              onchange={(e) => changeSeason((e.currentTarget as HTMLSelectElement).value)}
              class="px-2 py-1 rounded-lg text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="all">Histórico</option>
              {#each seasons as s (s.id)}
                <option value={String(s.id)}>{s.name}</option>
              {/each}
            </select>
          {/if}
        </div>

        {#if !hasPlayed}
          <p class="text-sm text-gray-500 dark:text-gray-400 py-6 text-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
            Aún no hay partidos jugados.
          </p>
        {:else if stats}
          <div class="grid grid-cols-3 gap-2">
            {#each [
              { label: 'Partidos', value: stats.gamesPlayed },
              { label: 'Goles', value: stats.goals },
              { label: 'MVPs', value: stats.mvps },
            ] as stat}
              <div class="p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-center">
                <p class="text-xl font-bold text-gray-900 dark:text-gray-100">{stat.value}</p>
                <p class="text-xs text-gray-500 dark:text-gray-400">{stat.label}</p>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <!-- Tier 2: admins only -->
      {#if authStore.isAdmin}
        <section class="mb-6 pt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3">Sanciones</h3>
          <SanctionManager {userId} />
        </section>
      {/if}

      <!-- Tier 3: the owner only -->
      {#if authStore.isOwner && role !== 'owner'}
        <section class="pt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-1">Permisos</h3>
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-3">
            Los admins pueden ver y editar las valoraciones de los jugadores.
          </p>
          {#if role === 'admin'}
            <button
              type="button"
              disabled={promoting}
              onclick={demote}
              class="px-3 py-1.5 rounded-lg text-sm font-medium border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50 transition-colors"
            >
              Quitar admin
            </button>
          {:else}
            <button
              type="button"
              disabled={promoting}
              onclick={promote}
              class="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-700 dark:hover:bg-gray-300 disabled:opacity-50 transition-colors"
            >
              Hacer admin
            </button>
          {/if}
        </section>
      {/if}
    {/if}
  </div>
</div>
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npm run check`
Expected: 0 errors.

- [ ] **Step 3: Verify all three tiers by hand**

With the dev servers running and your account as owner, open `/players`, click a player, and confirm:
- the stats section reads "Aún no hay partidos jugados" (production has no matches, and the local dev DB has few)
- the Sanciones section appears and a test sanction saves
- the Permisos section appears; promoting a test account flips the button to "Quitar admin"

Then drop yourself to admin (`npx tsx src/scripts/make-admin.ts elias.gb7@gmail.com`), hard-refresh, and confirm Permisos is gone while Sanciones remains. Restore owner afterwards with `npx tsx src/scripts/make-owner.ts elias.gb7@gmail.com` and hard-refresh again.

- [ ] **Step 4: Commit**

```bash
git add "frontend/src/routes/players/[id]/+page.svelte"
git commit -m "feat(players): add the player detail page with three permission tiers"
```

---

### Task 10: Swap navigation and delete the replaced pages

Only now, with working replacements verified by hand, are the old pages removed.

**Files:**
- Modify: `frontend/src/lib/components/NavBar.svelte`
- Delete: `frontend/src/routes/admin/sanctions/+page.svelte`
- Delete: `frontend/src/routes/admin/users/+page.svelte`

**Interfaces:**
- Consumes: `/players` from Tasks 8-9
- Produces: a **Jugadores** nav entry outside the admin-only block

- [ ] **Step 1: Add the Jugadores entry for everyone**

In `frontend/src/lib/components/NavBar.svelte`, add a Jugadores link in the section visible to all authenticated users — **not** inside `{#if authStore.isAdmin}` — in both the desktop and mobile menus.

Desktop:

```svelte
          <a
            href="/players"
            class="px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors {isActive('/players') ? 'bg-blush-50 dark:bg-blush-900 text-blush-700 dark:text-blush-100' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores
          </a>
```

Mobile:

```svelte
          <a
            href="/players"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/players') ? 'bg-blush-50 dark:bg-blush-900 text-blush-700 dark:text-blush-100' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores
          </a>
```

- [ ] **Step 2: Remove the replaced nav entries**

Delete all four blocks linking to `/admin/sanctions` and `/admin/users` (desktop and mobile for each). Leave `/admin/games`, `/admin/ratings` and `/admin/mock` untouched.

- [ ] **Step 3: Delete the replaced pages**

```bash
git rm frontend/src/routes/admin/sanctions/+page.svelte
git rm frontend/src/routes/admin/users/+page.svelte
```

- [ ] **Step 4: Verify nothing still references them**

Run: `grep -rn "admin/sanctions\|admin/users" frontend/src`
Expected: no matches.

`GET /api/admin/users` remains a backend endpoint and is still called via `api.getManagedUsers()` from Tasks 8-9 — only the page is gone.

- [ ] **Step 5: Full verification**

Run: `cd frontend && npm run check && npx vitest run`
Expected: 0 errors, all frontend tests pass.

Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: tsc clean; only the 7 pre-existing failures in `roster.test.ts`, `notifications.test.ts` and `games.test.ts`.

By hand: confirm Jugadores appears in the nav for a plain player account, that Sanciones and Administradores are gone, and that a plain player opening a player page sees stats only — no Sanciones section, no Permisos section.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/components/NavBar.svelte
git commit -m "feat(nav): replace Sanciones and Administradores with Jugadores"
```
