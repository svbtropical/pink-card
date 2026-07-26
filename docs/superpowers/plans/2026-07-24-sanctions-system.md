# Sanctions System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admins issue small/medium/severe sanctions that auto-ban a player for a month at 4 points, with manual permanent expulsion for severe cases; players see their own status.

**Architecture:** A pure decision module (`sanctionsLogic`) computes points/ban decisions and is unit-tested in isolation; a DB-facing service (`sanctionsService`) persists sanctions/bans and runs enforcement side-effects (dropping banned users from upcoming games, reusing the roster waitlist-promotion pattern). Express routes expose admin + self endpoints; the roster `join` endpoint calls the service to block banned users. Frontend adds an admin page, a Settings section, and a games-page ban banner.

**Tech Stack:** Express 5, Drizzle ORM + SQLite, Zod, Passport (session auth), SvelteKit (Svelte 5 runes), Tailwind v4, vitest + supertest.

## Global Constraints

- Constants (define once in `sanctionsLogic.ts`, import everywhere): point weights `SMALL=1, MEDIUM=3, SEVERE=6`; accumulation threshold `THRESHOLD=3`; games-ban size `GAMES_BAN=2`; severe ban `SEVERE_BAN_DAYS=30`.
- Three ban types by trigger: **`games`** (small/medium accumulation reaches 3 pts → barred 2 games), **`time`** (a severe sanction → 30-day ban), **`permanent`** (admin marks a severe as expulsion). A `games` ban lifts once 2 games have `completed` since it started; a `time` ban lifts at `endAt`; `permanent` never lifts (unless an admin lifts it).
- Datetime columns store ISO strings via `sql\`(datetime('now'))\`` default, matching every other table in `backend/src/db/schema.ts`.
- Backend ESM: local imports use the `.js` extension (e.g. `from '../db/schema.js'`).
- Admin endpoints use `isAdmin`; self endpoint uses `isAuthenticated`. All under `/api`.
- Reason is required (non-empty) on every sanction.
- Consumed sanctions (`banId` not null) are immutable — cannot be deleted.
- Expulsion is only valid on `level === 'severe'`.
- Spanish user-facing copy (matches the app), e.g. "Baneado hasta…", "Expulsado", "Sanciones".

---

### Task 1: Database schema — `sanctions` and `bans` tables

**Files:**
- Modify: `backend/src/db/schema.ts` (append two tables)
- Test: `backend/src/__tests__/schema.test.ts` (add table-shape assertions if that file asserts on tables; otherwise skip)

**Interfaces:**
- Produces: Drizzle tables `sanctions` and `bans` with the columns below; imported as `import { sanctions, bans } from '../db/schema.js'`.

- [ ] **Step 1: Append the two tables to `schema.ts`**

```ts
// Sanctions -- permanent disciplinary log, one row per sanction
export const sanctions = sqliteTable('sanctions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  level: text('level', { enum: ['small', 'medium', 'severe'] }).notNull(),
  points: integer('points').notNull(), // stored at issue time (1/2/4)
  reason: text('reason').notNull(),
  isExpulsion: integer('is_expulsion', { mode: 'boolean' }).notNull().default(false),
  issuedBy: integer('issued_by').notNull().references(() => users.id),
  banId: integer('ban_id').references(() => bans.id), // set when consumed by a ban
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Bans -- one row per ban. Three types:
//   games     -> barred for `gamesRequired` completed games since startAt (accumulation)
//   time      -> barred until endAt (severe = 30 days)
//   permanent -> expulsion (admin), never auto-lifts
export const bans = sqliteTable('bans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  type: text('type', { enum: ['games', 'time', 'permanent'] }).notNull(),
  reason: text('reason').notNull(),
  startAt: text('start_at').notNull().default(sql`(datetime('now'))`),
  gamesRequired: integer('games_required'), // games bans only (=2); null otherwise
  endAt: text('end_at'), // time bans only (start+30d); null for games/permanent
  liftedAt: text('lifted_at'),
  liftedBy: integer('lifted_by').references(() => users.id),
  createdBy: integer('created_by').references(() => users.id), // null = system accumulation ban
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});
```

Note: `sanctions.banId` references `bans` which is declared after it — Drizzle handles the forward reference via the `() => bans.id` thunk. Keep the `bans` table declared in the same file.

- [ ] **Step 2: Generate the migration**

Run: `cd backend && npm run db:generate`
Expected: a new file under `backend/drizzle/` (or the configured migrations dir) containing `CREATE TABLE sanctions` and `CREATE TABLE bans`. Inspect it to confirm both tables and the FK on `ban_id`.

- [ ] **Step 3: Apply the migration**

Run: `cd backend && npm run db:migrate`
Expected: exits 0; tables created.

- [ ] **Step 4: Commit**

```bash
git add backend/src/db/schema.ts backend/drizzle
git commit -m "feat(sanctions): add sanctions and bans tables"
```

---

### Task 2: Pure ban-decision logic + unit tests

Extract all math into a pure module so it is trivially testable without a DB.

**Files:**
- Create: `backend/src/services/sanctionsLogic.ts`
- Test: `backend/src/__tests__/sanctionsLogic.test.ts`

**Interfaces:**
- Produces:
  - `export const POINTS = { small: 1, medium: 3, severe: 6 } as const`
  - `export const THRESHOLD = 3`
  - `export const GAMES_BAN = 2`
  - `export const SEVERE_BAN_DAYS = 30`
  - `export function pointsFor(level: 'small'|'medium'|'severe'): number`
  - `export function sumPoints(items: { points: number }[]): number`
  - `export function reachesThreshold(activePointsTotal: number): boolean`
  - `export function banEndDate(startISO: string, days?: number): string` (returns "YYYY-MM-DD HH:mm:ss" `days` after `startISO`; default `SEVERE_BAN_DAYS`)
  - `export function gamesRemaining(gamesRequired: number, completedSince: number): number` (= `max(0, gamesRequired − completedSince)`)

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { POINTS, THRESHOLD, GAMES_BAN, SEVERE_BAN_DAYS, pointsFor, sumPoints, reachesThreshold, banEndDate, gamesRemaining } from '../services/sanctionsLogic.js';

describe('sanctionsLogic', () => {
  it('has the agreed weights and thresholds', () => {
    expect(POINTS).toEqual({ small: 1, medium: 3, severe: 6 });
    expect(THRESHOLD).toBe(3);
    expect(GAMES_BAN).toBe(2);
    expect(SEVERE_BAN_DAYS).toBe(30);
  });

  it('pointsFor maps each level', () => {
    expect(pointsFor('small')).toBe(1);
    expect(pointsFor('medium')).toBe(3);
    expect(pointsFor('severe')).toBe(6);
  });

  it('sumPoints adds point values', () => {
    expect(sumPoints([{ points: 1 }, { points: 3 }])).toBe(4);
    expect(sumPoints([])).toBe(0);
  });

  it('reachesThreshold: single-level triggers (3 small / 1 medium / 1 severe)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 1 }, { points: 1 }]))).toBe(true); // 3 small
    expect(reachesThreshold(sumPoints([{ points: 3 }]))).toBe(true); // 1 medium
    expect(reachesThreshold(sumPoints([{ points: 6 }]))).toBe(true); // 1 severe
  });

  it('reachesThreshold: mixes combine (1 small + 1 medium = 4)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 3 }]))).toBe(true);
  });

  it('reachesThreshold: below 3 does not trigger (2 small = 2)', () => {
    expect(reachesThreshold(sumPoints([{ points: 1 }, { points: 1 }]))).toBe(false);
  });

  it('banEndDate adds days (default 30)', () => {
    expect(banEndDate('2026-01-01 00:00:00')).toBe('2026-01-31 00:00:00');
    expect(banEndDate('2026-01-01 00:00:00', 7)).toBe('2026-01-08 00:00:00');
  });

  it('gamesRemaining floors at 0', () => {
    expect(gamesRemaining(2, 0)).toBe(2);
    expect(gamesRemaining(2, 1)).toBe(1);
    expect(gamesRemaining(2, 2)).toBe(0);
    expect(gamesRemaining(2, 3)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run src/__tests__/sanctionsLogic.test.ts`
Expected: FAIL — module `sanctionsLogic.js` not found.

- [ ] **Step 3: Write the implementation**

```ts
export const POINTS = { small: 1, medium: 3, severe: 6 } as const;
export const THRESHOLD = 3;
export const GAMES_BAN = 2;
export const SEVERE_BAN_DAYS = 30;

export type SanctionLevel = keyof typeof POINTS;

export function pointsFor(level: SanctionLevel): number {
  return POINTS[level];
}

export function sumPoints(items: { points: number }[]): number {
  return items.reduce((acc, i) => acc + i.points, 0);
}

export function reachesThreshold(activePointsTotal: number): boolean {
  return activePointsTotal >= THRESHOLD;
}

// Formats to the same "YYYY-MM-DD HH:mm:ss" shape SQLite's datetime('now') produces.
export function banEndDate(startISO: string, days: number = SEVERE_BAN_DAYS): string {
  const start = new Date(startISO.replace(' ', 'T') + 'Z');
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return end.toISOString().replace('T', ' ').slice(0, 19);
}

export function gamesRemaining(gamesRequired: number, completedSince: number): number {
  return Math.max(0, gamesRequired - completedSince);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx vitest run src/__tests__/sanctionsLogic.test.ts`
Expected: PASS (all 7 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/sanctionsLogic.ts backend/src/__tests__/sanctionsLogic.test.ts
git commit -m "feat(sanctions): pure points/ban-threshold logic with tests"
```

---

### Task 3: Sanctions service (persistence + enforcement side-effects)

**Files:**
- Create: `backend/src/services/sanctionsService.ts`

**Interfaces:**
- Consumes: `db`, `sanctions`, `bans`, `games`, `gamePlayers` tables; `pointsFor`, `sumPoints`, `reachesThreshold`, `banEndDate` from `sanctionsLogic.js`.
- Produces:
  - `getStatus(userId): Promise<BanStatus>` where `BanStatus = { activePoints: number; isBanned: boolean; isExpelled: boolean; currentBan: Ban | null; gamesRemaining: number | null }`
  - `issueSanction(input: { userId: number; level: SanctionLevel; reason: string; isExpulsion: boolean; issuedBy: number }): Promise<{ sanction: Sanction; ban: Ban | null }>`
  - `deleteSanction(id: number): Promise<{ ok: boolean; reason?: string }>`
  - `liftBan(banId: number, adminId: number): Promise<Ban | null>`
  - `getUserHistory(userId): Promise<{ sanctions: Sanction[]; bans: Ban[]; activePoints: number; lifetimePoints: number; timesBanned: number }>`

- [ ] **Step 1: Implement the service**

```ts
import { db } from '../db/index.js';
import { sanctions, bans, games, gamePlayers } from '../db/schema.js';
import { eq, and, isNull, asc, inArray } from 'drizzle-orm';
import { pointsFor, sumPoints, reachesThreshold, banEndDate, gamesRemaining, GAMES_BAN, SEVERE_BAN_DAYS, type SanctionLevel } from './sanctionsLogic.js';

type Ban = typeof bans.$inferSelect;
type Sanction = typeof sanctions.$inferSelect;

function nowDb(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// SQLite datetime('now') => "YYYY-MM-DD HH:mm:ss" (UTC, no zone); game dates may be full ISO.
// Normalize both so Date comparison is timezone-correct.
function parseDbDate(s: string): Date {
  return new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
}

// Count team games that have completed at/after a ban's start (the 2-game counter).
async function completedGamesSince(tx: any, startISO: string): Promise<number> {
  const rows = await tx.select({ date: games.date }).from(games).where(eq(games.status, 'completed'));
  const start = parseDbDate(startISO);
  return rows.filter((r: { date: string }) => parseDbDate(r.date) >= start).length;
}

async function isBanActive(tx: any, ban: Ban): Promise<boolean> {
  if (ban.liftedAt) return false;
  if (ban.type === 'permanent') return true;
  if (ban.type === 'time') return ban.endAt !== null && parseDbDate(ban.endAt) > new Date();
  // games ban: active while fewer than gamesRequired games have completed since it started
  const done = await completedGamesSince(tx, ban.startAt);
  return done < (ban.gamesRequired ?? 0);
}

// Most restrictive active ban (permanent > time > games), or null.
async function findActiveBan(tx: any, userId: number): Promise<Ban | null> {
  const rows: Ban[] = await tx.select().from(bans)
    .where(and(eq(bans.userId, userId), isNull(bans.liftedAt)));
  const active: Ban[] = [];
  for (const b of rows) if (await isBanActive(tx, b)) active.push(b);
  if (!active.length) return null;
  const rank = { permanent: 3, time: 2, games: 1 } as const;
  return active.sort((a, b) => rank[b.type] - rank[a.type])[0];
}

async function activeSanctions(tx: any, userId: number): Promise<Sanction[]> {
  return tx.select().from(sanctions)
    .where(and(eq(sanctions.userId, userId), isNull(sanctions.banId)));
}

// Remove a banned user from every upcoming game and auto-promote the waitlist.
// Mirrors the leave logic in routes/roster.ts.
async function dropFromUpcomingGames(tx: any, userId: number): Promise<number[]> {
  const affectedGameIds: number[] = [];
  const entries = await tx.select({ id: gamePlayers.id, gameId: gamePlayers.gameId, status: gamePlayers.status })
    .from(gamePlayers)
    .innerJoin(games, eq(gamePlayers.gameId, games.id))
    .where(and(eq(gamePlayers.userId, userId), eq(games.status, 'upcoming')));

  for (const entry of entries) {
    await tx.delete(gamePlayers).where(eq(gamePlayers.id, entry.id));
    affectedGameIds.push(entry.gameId);
    if (entry.status === 'confirmed') {
      const [first] = await tx.select().from(gamePlayers)
        .where(and(eq(gamePlayers.gameId, entry.gameId), eq(gamePlayers.status, 'waitlisted')))
        .orderBy(asc(gamePlayers.waitlistPosition)).limit(1);
      if (first) {
        await tx.update(gamePlayers).set({ status: 'confirmed', waitlistPosition: null })
          .where(eq(gamePlayers.id, first.id));
        const rest = await tx.select().from(gamePlayers)
          .where(and(eq(gamePlayers.gameId, entry.gameId), eq(gamePlayers.status, 'waitlisted')))
          .orderBy(asc(gamePlayers.waitlistPosition));
        for (let i = 0; i < rest.length; i++) {
          await tx.update(gamePlayers).set({ waitlistPosition: i + 1 }).where(eq(gamePlayers.id, rest[i].id));
        }
      }
    }
  }
  return affectedGameIds;
}

export type BanStatus = {
  activePoints: number; isBanned: boolean; isExpelled: boolean;
  currentBan: Ban | null; gamesRemaining: number | null; // gamesRemaining set only for a games ban
};

export async function getStatus(userId: number): Promise<BanStatus> {
  const active = await activeSanctions(db, userId);
  const currentBan = await findActiveBan(db, userId);
  let remaining: number | null = null;
  if (currentBan && currentBan.type === 'games') {
    const done = await completedGamesSince(db, currentBan.startAt);
    remaining = gamesRemaining(currentBan.gamesRequired ?? 0, done);
  }
  return {
    activePoints: sumPoints(active),
    isBanned: currentBan !== null,
    isExpelled: currentBan !== null && currentBan.type === 'permanent',
    currentBan,
    gamesRemaining: remaining,
  };
}

export async function issueSanction(input: {
  userId: number; level: SanctionLevel; reason: string; isExpulsion: boolean; issuedBy: number;
}): Promise<{ sanction: Sanction; ban: Ban | null }> {
  const points = pointsFor(input.level);
  const expulsion = input.level === 'severe' && input.isExpulsion;

  return db.transaction(async (tx) => {
    const [sanction] = await tx.insert(sanctions).values({
      userId: input.userId, level: input.level, points,
      reason: input.reason, isExpulsion: expulsion, issuedBy: input.issuedBy,
    }).returning();

    let ban: Ban | null = null;
    const start = nowDb();

    if (expulsion) {
      // Severe + expulsion -> permanent ban
      [ban] = await tx.insert(bans).values({
        userId: input.userId, type: 'permanent', reason: input.reason,
        startAt: start, endAt: null, gamesRequired: null, createdBy: input.issuedBy,
      }).returning();
    } else if (input.level === 'severe') {
      // Severe -> 30-day time ban (independent of accumulated points)
      [ban] = await tx.insert(bans).values({
        userId: input.userId, type: 'time', reason: input.reason,
        startAt: start, endAt: banEndDate(start, SEVERE_BAN_DAYS), gamesRequired: null, createdBy: input.issuedBy,
      }).returning();
    } else {
      // Small/medium -> games ban when active points reach the threshold (3)
      const active = await activeSanctions(tx, input.userId);
      if (reachesThreshold(sumPoints(active))) {
        [ban] = await tx.insert(bans).values({
          userId: input.userId, type: 'games',
          reason: `Acumulación de ${sumPoints(active)} puntos de sanción`,
          startAt: start, gamesRequired: GAMES_BAN, endAt: null, createdBy: null,
        }).returning();
      }
    }

    if (ban) {
      // Consume all currently-active sanctions (incl. the one just inserted) into this ban
      const active = await activeSanctions(tx, input.userId);
      const ids = active.map(s => s.id);
      if (ids.length) {
        await tx.update(sanctions).set({ banId: ban.id }).where(inArray(sanctions.id, ids));
      }
      await dropFromUpcomingGames(tx, input.userId);
    }

    return { sanction, ban };
  });
}

export async function deleteSanction(id: number): Promise<{ ok: boolean; reason?: string }> {
  const [row] = await db.select().from(sanctions).where(eq(sanctions.id, id));
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.banId !== null) return { ok: false, reason: 'consumed' };
  await db.delete(sanctions).where(eq(sanctions.id, id));
  return { ok: true };
}

export async function liftBan(banId: number, adminId: number): Promise<Ban | null> {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const [updated] = await db.update(bans)
    .set({ liftedAt: now, liftedBy: adminId })
    .where(and(eq(bans.id, banId), isNull(bans.liftedAt)))
    .returning();
  return updated ?? null;
}

export async function getUserHistory(userId: number) {
  const s: Sanction[] = await db.select().from(sanctions)
    .where(eq(sanctions.userId, userId)).orderBy(asc(sanctions.createdAt));
  const b: Ban[] = await db.select().from(bans)
    .where(eq(bans.userId, userId)).orderBy(asc(bans.createdAt));
  const active = s.filter(x => x.banId === null);
  return {
    sanctions: s, bans: b,
    activePoints: sumPoints(active),
    lifetimePoints: sumPoints(s),
    timesBanned: b.length,
  };
}
```

- [ ] **Step 2: Type-check compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors from `sanctionsService.ts`. (This service is integration-tested via the routes in Task 6.)

- [ ] **Step 3: Commit**

```bash
git add backend/src/services/sanctionsService.ts
git commit -m "feat(sanctions): persistence + ban lifecycle service with waitlist-safe drop"
```

---

### Task 4: Block banned users from joining games

**Files:**
- Modify: `backend/src/routes/roster.ts` (the `POST /:id/join` handler)

**Interfaces:**
- Consumes: `getStatus` from `sanctionsService.js`.

- [ ] **Step 1: Import the service** — add near the other imports in `roster.ts`:

```ts
import { getStatus } from '../services/sanctionsService.js';
```

- [ ] **Step 2: Guard the join handler** — inside `POST /:id/join`, right after `const userId = req.user!.id;` (before the `db.transaction`), insert:

```ts
    const sanctionStatus = await getStatus(userId);
    if (sanctionStatus.isBanned) {
      return res.status(403).json({
        message: sanctionStatus.isExpelled
          ? 'Has sido expulsado y no puedes unirte a partidos'
          : 'Estás sancionado y no puedes unirte a partidos',
        banType: sanctionStatus.currentBan?.type ?? null,     // 'games' | 'time' | 'permanent'
        bannedUntil: sanctionStatus.currentBan?.endAt ?? null, // set for 'time' bans
        gamesRemaining: sanctionStatus.gamesRemaining,         // set for 'games' bans
      });
    }
```

- [ ] **Step 3: Type-check**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/roster.ts
git commit -m "feat(sanctions): block banned/expelled users from joining games"
```

---

### Task 5: API routes

**Files:**
- Create: `backend/src/routes/sanctions.ts`
- Modify: `backend/src/app.ts` (register the router)

**Interfaces:**
- Produces endpoints:
  - `GET /api/sanctions/me` (auth) → `getUserHistory(self) + getStatus(self)`
  - `GET /api/sanctions/admin/overview` (admin) → array of `{ id, displayName, avatarUrl, activePoints, status }`
  - `GET /api/sanctions/admin/user/:id` (admin) → `getUserHistory(:id)` with issuer/user display names
  - `POST /api/sanctions/admin/user/:id` (admin) → `issueSanction`
  - `DELETE /api/sanctions/admin/:id` (admin) → `deleteSanction`
  - `POST /api/sanctions/admin/ban/:id/lift` (admin) → `liftBan`

- [ ] **Step 1: Create the router**

```ts
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, sanctions, bans } from '../db/schema.js';
import { eq, asc } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getStatus, issueSanction, deleteSanction, liftBan, getUserHistory } from '../services/sanctionsService.js';

export const sanctionsRouter = Router();

const issueSchema = z.object({
  level: z.enum(['small', 'medium', 'severe']),
  reason: z.string().trim().min(1, 'Reason is required'),
  isExpulsion: z.boolean().optional().default(false),
});

// --- Self ---
sanctionsRouter.get('/me', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const history = await getUserHistory(userId);
    const status = await getStatus(userId);
    res.json({ ...history, status });
  } catch (e) {
    console.error('Error getting own sanctions:', e);
    res.status(500).json({ message: 'Failed to load sanctions' });
  }
});

// --- Admin ---
sanctionsRouter.get('/admin/overview', isAdmin, async (_req: Request, res: Response) => {
  try {
    const players = await db.select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl })
      .from(users).orderBy(asc(users.displayName));
    const rows = await Promise.all(players.map(async (p) => {
      const status = await getStatus(p.id);
      return {
        ...p,
        activePoints: status.activePoints,
        isBanned: status.isBanned,
        isExpelled: status.isExpelled,
        banType: status.currentBan?.type ?? null,
        bannedUntil: status.currentBan?.endAt ?? null,
        gamesRemaining: status.gamesRemaining,
      };
    }));
    res.json(rows);
  } catch (e) {
    console.error('Error getting sanctions overview:', e);
    res.status(500).json({ message: 'Failed to load overview' });
  }
});

sanctionsRouter.get('/admin/user/:id', isAdmin, async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) return res.status(400).json({ message: 'Invalid user ID' });
    const [user] = await db.select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl })
      .from(users).where(eq(users.id, userId));
    if (!user) return res.status(404).json({ message: 'User not found' });
    const history = await getUserHistory(userId);
    const status = await getStatus(userId);
    res.json({ user, ...history, status });
  } catch (e) {
    console.error('Error getting user sanctions:', e);
    res.status(500).json({ message: 'Failed to load user sanctions' });
  }
});

sanctionsRouter.post('/admin/user/:id', isAdmin, validate(issueSchema), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id as string, 10);
    if (isNaN(userId)) return res.status(400).json({ message: 'Invalid user ID' });
    const { level, reason, isExpulsion } = req.body;
    if (isExpulsion && level !== 'severe') {
      return res.status(400).json({ message: 'Only severe sanctions can be expulsions' });
    }
    const result = await issueSanction({ userId, level, reason, isExpulsion, issuedBy: req.user!.id });
    res.status(201).json(result);
  } catch (e) {
    console.error('Error issuing sanction:', e);
    res.status(500).json({ message: 'Failed to issue sanction' });
  }
});

sanctionsRouter.delete('/admin/:id', isAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) return res.status(400).json({ message: 'Invalid sanction ID' });
    const result = await deleteSanction(id);
    if (!result.ok) {
      const status = result.reason === 'not_found' ? 404 : 400;
      const message = result.reason === 'consumed'
        ? 'No se puede borrar una sanción ya aplicada en un baneo'
        : 'Sanción no encontrada';
      return res.status(status).json({ message });
    }
    res.json({ message: 'Sanción eliminada' });
  } catch (e) {
    console.error('Error deleting sanction:', e);
    res.status(500).json({ message: 'Failed to delete sanction' });
  }
});

sanctionsRouter.post('/admin/ban/:id/lift', isAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) return res.status(400).json({ message: 'Invalid ban ID' });
    const lifted = await liftBan(id, req.user!.id);
    if (!lifted) return res.status(404).json({ message: 'Ban not found or already lifted' });
    res.json(lifted);
  } catch (e) {
    console.error('Error lifting ban:', e);
    res.status(500).json({ message: 'Failed to lift ban' });
  }
});
```

- [ ] **Step 2: Register the router in `app.ts`** — add an import beside the others and mount it after the other `/api` routes:

```ts
import { sanctionsRouter } from './routes/sanctions.js';
// ...
app.use('/api/sanctions', sanctionsRouter);
```

- [ ] **Step 3: Type-check**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/sanctions.ts backend/src/app.ts
git commit -m "feat(sanctions): admin + self API endpoints"
```

---

### Task 6: Backend integration tests (real in-memory DB)

Use the same real-SQLite integration style the repo already uses for DB-touching flows (`schema.test.ts` / `roster.test.ts` build a temp DB). Mirror whichever of those two sets up a real `better-sqlite3` DB and runs Drizzle migrations; if only the proxy-mock style exists, create a small real-DB harness in this test file.

**Files:**
- Create: `backend/src/__tests__/sanctions.test.ts`

- [ ] **Step 1: Write tests covering the ban lifecycle and enforcement**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
// Set up a real in-memory SQLite DB + Drizzle migrations, then import the service.
// (Follow the existing real-DB harness pattern used elsewhere in __tests__.)
import { issueSanction, getStatus, deleteSanction, liftBan } from '../services/sanctionsService.js';
// ...seed helper: createUser(), createUpcomingGame(), joinGame(userId, gameId)

const S = (userId: number, level: 'small'|'medium'|'severe', isExpulsion = false) =>
  issueSanction({ userId, level, reason: 'x', isExpulsion, issuedBy: 1 });

describe('sanctions lifecycle', () => {
  it('3 small triggers a 2-game (games) ban and resets active points', async () => {
    const u = await createUser();
    await S(u.id, 'small'); await S(u.id, 'small');
    let st = await getStatus(u.id);
    expect(st.isBanned).toBe(false);
    expect(st.activePoints).toBe(2);
    const { ban } = await S(u.id, 'small'); // 3rd -> 3 pts
    expect(ban?.type).toBe('games');
    expect(ban?.gamesRequired).toBe(2);
    st = await getStatus(u.id);
    expect(st.isBanned).toBe(true);
    expect(st.isExpelled).toBe(false);
    expect(st.activePoints).toBe(0);       // consumed & reset
    expect(st.gamesRemaining).toBe(2);
  });

  it('1 medium alone triggers a games ban; 1 small + 1 medium (=4) also bans', async () => {
    const a = await createUser();
    expect((await S(a.id, 'medium')).ban?.type).toBe('games');
    const b = await createUser();
    await S(b.id, 'small');
    expect((await S(b.id, 'medium')).ban?.type).toBe('games');
  });

  it('games ban lifts once 2 games have completed since it started', async () => {
    const u = await createUser();
    await S(u.id, 'medium'); // games ban, gamesRequired 2
    expect((await getStatus(u.id)).isBanned).toBe(true);
    await createCompletedGame(); // helper: inserts a game with status 'completed' and a future-of-ban date
    expect((await getStatus(u.id)).gamesRemaining).toBe(1);
    await createCompletedGame();
    const st = await getStatus(u.id);
    expect(st.isBanned).toBe(false);
    expect(st.gamesRemaining).toBe(null);
  });

  it('severe (no expulsion) creates a 30-day time ban', async () => {
    const u = await createUser();
    const { ban } = await S(u.id, 'severe');
    expect(ban?.type).toBe('time');
    expect(ban?.endAt).not.toBeNull();
    expect((await getStatus(u.id)).isBanned).toBe(true);
  });

  it('severe + expulsion creates a permanent ban (expelled)', async () => {
    const u = await createUser();
    const { ban } = await S(u.id, 'severe', true);
    expect(ban?.type).toBe('permanent');
    expect((await getStatus(u.id)).isExpelled).toBe(true);
  });

  it('lifting a ban clears the status', async () => {
    const u = await createUser();
    const { ban } = await S(u.id, 'severe', true);
    await liftBan(ban!.id, 1);
    expect((await getStatus(u.id)).isBanned).toBe(false);
  });

  it('deleteSanction is blocked for consumed sanctions', async () => {
    const u = await createUser();
    const { sanction } = await S(u.id, 'severe'); // time ban -> severe sanction consumed
    const res = await deleteSanction(sanction.id);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('consumed');
  });

  it('banning drops the user from an upcoming game they joined', async () => {
    const u = await createUser();
    const g = await createUpcomingGame();
    await joinGame(u.id, g.id);
    await S(u.id, 'severe');
    expect(await isOnRoster(u.id, g.id)).toBe(false); // helper: query game_players
  });
});
```

- [ ] **Step 2: Run and iterate to green**

Run: `cd backend && npx vitest run src/__tests__/sanctions.test.ts`
Expected: all pass. Fix the service if any fail.

- [ ] **Step 3: Full backend suite still green**

Run: `cd backend && npm test`
Expected: PASS (no regressions in roster/stats).

- [ ] **Step 4: Commit**

```bash
git add backend/src/__tests__/sanctions.test.ts
git commit -m "test(sanctions): lifecycle, reset, expulsion, enforcement"
```

---

### Task 7: Frontend API client + types

**Files:**
- Modify: `frontend/src/lib/api/client.ts`

**Interfaces:**
- Produces (mirror the existing method style in `client.ts`):
  - types `SanctionLevel = 'small'|'medium'|'severe'`, `Sanction`, `Ban`, `SanctionStatus`, `UserSanctions`, `SanctionOverviewRow`
  - `api.getMySanctions(): Promise<UserSanctions & { status: SanctionStatus }>`
  - `api.getSanctionsOverview(): Promise<SanctionOverviewRow[]>`
  - `api.getUserSanctions(userId): Promise<...>`
  - `api.issueSanction(userId, { level, reason, isExpulsion }): Promise<...>`
  - `api.deleteSanction(id): Promise<...>`
  - `api.liftBan(banId): Promise<...>`

- [ ] **Step 1:** Read `client.ts` to copy its fetch-wrapper + type conventions, then add the types and methods above using the exact same request helper the other methods use (same base URL, credentials, error handling). Match casing of existing methods.

- [ ] **Step 2: Type-check the frontend**

Run: `cd frontend && npm run check`
Expected: no new type errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/api/client.ts
git commit -m "feat(sanctions): frontend API client methods and types"
```

---

### Task 8: Admin sanctions page + nav

**Files:**
- Create: `frontend/src/routes/admin/sanctions/+page.svelte`
- Modify: `frontend/src/lib/components/NavBar.svelte` (add "Sanciones" nav item, desktop + mobile, with `isActive('/admin/sanctions')`)

- [ ] **Step 1:** Build `/admin/sanctions` mirroring `frontend/src/routes/admin/ratings/+page.svelte` + `RatingManager.svelte` for structure/styling (searchable player list). Page root uses `<div class="bg-gray-50 dark:bg-transparent">` (no `min-h-screen`, consistent with the sticky-footer layout). For each player row show name, avatar, `activePoints`**/3**, and a status badge driven by `banType`:
  - OK → neutral `bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400`
  - `games` → `bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400` reading `Baneado: {gamesRemaining} partidos`
  - `time` → same amber, reading `Baneado hasta {DD/MM}` (from `bannedUntil`)
  - `permanent` → `bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400` reading `Expulsado`

  Selecting a player loads `getUserSanctions(id)` and shows: sanction history (level chip, reason, date, "consumida"/"activa"), ban history, and an **issue form** — level `<select>` (small/medium/severe), required reason `<input>`, and an **"Expulsión"** checkbox rendered only when `level === 'severe'`. Wire buttons to `issueSanction`, `deleteSanction` (only on active sanctions), and `liftBan`. Use `showToast` for results and refresh after each action. Primary buttons use `bg-blush-600 dark:bg-blush-700 text-white`; destructive uses red text; focus rings `focus:ring-gray-400 dark:focus:ring-gray-500` — matching the contained-pink system already in the app.

- [ ] **Step 2:** In `NavBar.svelte`, add a "Sanciones" `<a href="/admin/sanctions">` inside the admin cluster (desktop, after "Jugadores de prueba") and in the mobile menu, copying the exact classes of the neighboring admin links and using `{isActive('/admin/sanctions') ? 'bg-blush-50 dark:bg-blush-900 text-blush-700 dark:text-blush-400' : '...'}`.

- [ ] **Step 3: Verify build + drive it**

Run: `cd frontend && npm run check` (expect clean), then load `/admin/sanctions` as an admin, issue a small sanction to a test player ×4, and confirm the badge flips to "Baneado hasta …" and active points reset to 0/4.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/admin/sanctions/+page.svelte frontend/src/lib/components/NavBar.svelte
git commit -m "feat(sanctions): admin sanctions page + nav"
```

---

### Task 9: User self-view (Settings section) + ban banner

**Files:**
- Modify: `frontend/src/routes/settings/+page.svelte` (add "Mis sanciones" section)
- Create: `frontend/src/lib/components/SanctionBanner.svelte`
- Modify: `frontend/src/routes/games/+page.svelte` (render `SanctionBanner`; disable join is handled server-side + reflected via banner)

- [ ] **Step 1:** In Settings, add a "Mis sanciones" card that calls `api.getMySanctions()` on mount and shows: active points `x/4`, current status (OK / `Baneado hasta DD/MM` / `Expulsado`), and a list of the user's sanctions (level chip, reason, date). Reuse the existing settings card styling (`bg-white dark:bg-gray-800 rounded-lg … p-6`).

- [ ] **Step 2:** Create `SanctionBanner.svelte`: on mount fetch `getMySanctions()`; if `status.isBanned`, render a prominent banner keyed on `status.currentBan.type`:
  - `permanent` → red (`bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-400`): `Has sido expulsado: {currentBan.reason}`
  - `time` → amber: `Estás sancionado hasta el {DD/MM/YYYY}: {currentBan.reason}` (from `currentBan.endAt`)
  - `games` → amber: `Estás sancionado — te quedan {status.gamesRemaining} partidos: {currentBan.reason}`
  Render nothing if not banned.

- [ ] **Step 3:** Mount `<SanctionBanner />` at the top of the games page content (`frontend/src/routes/games/+page.svelte`, inside the `max-w-lg` container, above the header). The join button on the game detail page already surfaces the server's 403 message via `showToast`; no client-side gating needed, but confirm the toast reads the Spanish message.

- [ ] **Step 4: Verify**

Run: `cd frontend && npm run check` (clean). As a banned test player: load `/games` → banner visible; open a game and try to join → toast "Estás sancionado…"; check Settings → "Mis sanciones" shows the ban. As an admin, lift the ban → banner and block clear.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/settings/+page.svelte frontend/src/lib/components/SanctionBanner.svelte frontend/src/routes/games/+page.svelte
git commit -m "feat(sanctions): user self-view section + games-page ban banner"
```

---

### Task 10: End-to-end verification pass

- [ ] **Step 1:** With backend + frontend running, walk the full flow as admin then as the sanctioned player:
  1. Admin issues 2 small → player OK (2/3 points, can still join a game).
  2. Admin issues a 3rd small → player auto-banned for 2 games; if they were on an upcoming game, they're dropped and the waitlist promoted.
  3. Player sees banner on `/games` ("te quedan 2 partidos"), "Mis sanciones" in Settings, and a 403 toast when trying to join.
  4. Complete 2 games → the games ban lifts; the player can join again.
  5. Admin issues a severe (no expulsion) to another player → 30-day time ban; badge "Baneado hasta …".
  6. Admin issues severe + Expulsión to a third player → permanent ban; badge "Expulsado".
  7. Admin lifts each ban → statuses clear.
- [ ] **Step 2:** Run full test suites: `cd backend && npm test` and `cd frontend && npm run check`. Both green.
- [ ] **Step 3:** Final commit if any fixups were needed.

---

## Self-Review

- **Spec coverage:** points/threshold (Task 2), consume-&-reset + history/stats (Task 3, `getUserHistory`), manual permanent expulsion (Task 3/5), enforcement + drop-from-games + waitlist promotion (Task 3/4), admin page + nav (Task 8), self-view + banner (Task 9), constants for later tuning (Task 2 Global Constraints), required reason + expulsion-only-on-severe validation (Task 5), locked consumed sanctions (Task 3/5). All covered.
- **Type consistency:** `getStatus`, `issueSanction`, `deleteSanction`, `liftBan`, `getUserHistory` signatures are defined in Task 3 and consumed unchanged in Tasks 4–7. Endpoint paths in Task 5 match the client methods in Task 7.
- **Placeholder scan:** backend tasks contain complete code; frontend tasks (8, 9) specify exact files, props, endpoints, class strings, and the existing components to mirror rather than restating full Svelte markup — deliberate, since the executor has the codebase and must match established component styling.
- **Deviations to expect:** Task 6's real-DB harness depends on the repo's existing integration-test setup; if none exists in reusable form, the first sub-step is to stand up a `better-sqlite3` in-memory DB + `migrate()` in the test file.
