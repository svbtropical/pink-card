# Mock Players Admin Tool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin-only page at `/admin/ratings` area that creates mock player accounts by name and wipes non-admin data — used for demos and manual UI testing.

**Architecture:** Two new endpoints under `/api/admin/mock/`, implemented in a separate `backend/src/routes/mock.ts` router mounted in `app.ts`. A single `/admin/mock/+page.svelte` renders both sections (create form + wipe card). New API client methods, new NavBar admin link. Kept in one router file + one page file to make removal trivial when the app is production-ready.

**Tech Stack:** Express 5, Drizzle ORM (SQLite), Zod validation, argon2, Svelte 5 runes, Vitest with proxy-based DB mock.

**Spec:** [2026-04-17-mock-players-admin-tool-design.md](../specs/2026-04-17-mock-players-admin-tool-design.md)

---

## File Map

**Backend:**
- Create: `backend/src/routes/mock.ts` — `mockRouter` with `POST /player` and `POST /wipe`
- Modify: `backend/src/app.ts` — import + mount `mockRouter` at `/api/admin/mock`
- Create: `backend/src/__tests__/mock-players.test.ts` — coverage for both endpoints

**Frontend:**
- Modify: `frontend/src/lib/api/client.ts` — add `MockPlayerCreated` + `WipeResult` types, `createMockPlayer`, `wipeMockData` methods
- Create: `frontend/src/routes/admin/mock/+page.svelte` — create form + wipe card, both sections inline
- Modify: `frontend/src/lib/components/NavBar.svelte` — new admin link (desktop + mobile): "Jugadores de prueba" → `/admin/mock`

No new dependencies. No schema changes.

---

## Task 1: Backend endpoints (TDD)

**Files:**
- Create: `backend/src/__tests__/mock-players.test.ts`
- Create: `backend/src/routes/mock.ts`
- Modify: `backend/src/app.ts`

### Step 1: Write the failing tests

Create `backend/src/__tests__/mock-players.test.ts` with exactly:

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Request, Response, NextFunction } from 'express';

// Track DB calls
let dbCalls: { method: string; args: any[] }[] = [];
let mockDbResponses: any[][] = [];
let responseIndex = 0;

vi.mock('../db/index.js', () => {
  const handler: ProxyHandler<any> = {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      if (prop === 'transaction') {
        return async (fn: any) => {
          return fn(new Proxy({}, handler));
        };
      }
      return (...args: any[]) => {
        dbCalls.push({ method: String(prop), args });
        const innerHandler: ProxyHandler<any> = {
          get(_t, innerProp) {
            if (innerProp === 'then') {
              const data = mockDbResponses[responseIndex] ?? [];
              responseIndex++;
              return (resolve: any) => resolve(data);
            }
            return (...innerArgs: any[]) => {
              dbCalls.push({ method: String(innerProp), args: innerArgs });
              return new Proxy({}, innerHandler);
            };
          },
        };
        return new Proxy({}, innerHandler);
      };
    },
  };

  return {
    db: new Proxy({}, handler),
  };
});

vi.mock('argon2', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('$argon2id$v=19$m=65536,t=3,p=4$stubhash'),
  },
}));

function mockAuth(user: Partial<Express.User>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.user = user as Express.User;
    (req as any).isAuthenticated = () => true;
    next();
  };
}

const adminUser: Partial<Express.User> = {
  id: 1, email: 'admin@test.com', displayName: 'Admin User',
  role: 'admin', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

const playerUser: Partial<Express.User> = {
  id: 2, email: 'player@test.com', displayName: 'Player User',
  role: 'player', emailVerified: true, passwordHash: null,
  googleId: null, avatarUrl: null, createdAt: new Date().toISOString(),
};

describe('Mock Players Endpoints', () => {
  let mockRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/mock.js');
    mockRouter = mod.mockRouter;
  });

  beforeEach(() => {
    dbCalls = [];
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User> | null) {
    const testApp = express();
    testApp.use(express.json());
    if (user) testApp.use(mockAuth(user));
    testApp.use('/api/admin/mock', mockRouter);
    return testApp;
  }

  // --- POST /player ---

  it('POST /player creates a mock user with admin auth', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 42,
      displayName: 'Diego',
    });
    expect(res.body.email).toMatch(/@demo\.local$/);
  });

  it('POST /player returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });
    expect(res.status).toBe(403);
  });

  it('POST /player returns 401 when unauthenticated', async () => {
    const app = appFor(null);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });
    expect(res.status).toBe(401);
  });

  it('POST /player rejects empty displayName', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '' });
    expect(res.status).toBe(400);
  });

  it('POST /player rejects whitespace-only displayName', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '   ' });
    expect(res.status).toBe(400);
  });

  it('POST /player rejects displayName over 100 chars', async () => {
    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'x'.repeat(101) });
    expect(res.status).toBe(400);
  });

  it('POST /player inserts with emailVerified=true, default ratings, role=player', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: 'Diego' });

    const insertCall = dbCalls.find(c => c.method === 'values');
    expect(insertCall).toBeDefined();
    const row = insertCall!.args[0];
    expect(row).toMatchObject({
      displayName: 'Diego',
      emailVerified: true,
      role: 'player',
      technique: 3,
      stamina: 3,
      positioning: 3,
    });
    expect(row.email).toMatch(/^diego-[a-z0-9]{4}@demo\.local$/);
    expect(row.passwordHash).toBeTruthy();
  });

  it('POST /player trims displayName', async () => {
    mockDbResponses = [
      [{ id: 42, displayName: 'Diego', email: 'diego-abcd@demo.local' }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .post('/api/admin/mock/player')
      .send({ displayName: '  Diego  ' });

    expect(res.status).toBe(201);
    const insertCall = dbCalls.find(c => c.method === 'values');
    expect(insertCall!.args[0].displayName).toBe('Diego');
  });

  // --- POST /wipe ---

  it('POST /wipe returns 200 with deletion counts for admin', async () => {
    // 10 count queries return one row each with { c: N }; 10 deletes resolve to [].
    mockDbResponses = [
      [{ c: 3 }],  // mvpVotes
      [{ c: 4 }],  // playerGoals
      [{ c: 0 }],  // scoreChangeHistory
      [{ c: 8 }],  // gamePlayers
      [{ c: 2 }],  // games
      [{ c: 1 }],  // verificationTokens
      [{ c: 5 }],  // inviteTokens
      [{ c: 0 }],  // recurringSchedules
      [{ c: 2 }],  // seasons
      [{ c: 6 }],  // users (excluding admin)
      // 10 more empty responses for the deletes:
      [], [], [], [], [], [], [], [], [], [],
    ];

    const app = appFor(adminUser);
    const res = await request(app).post('/api/admin/mock/wipe');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      mvpVotesDeleted: 3,
      playerGoalsDeleted: 4,
      scoreChangesDeleted: 0,
      gamePlayersDeleted: 8,
      gamesDeleted: 2,
      verificationTokensDeleted: 1,
      inviteTokensDeleted: 5,
      schedulesDeleted: 0,
      seasonsDeleted: 2,
      usersDeleted: 6,
    });
  });

  it('POST /wipe returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app).post('/api/admin/mock/wipe');
    expect(res.status).toBe(403);
  });

  it('POST /wipe returns 401 when unauthenticated', async () => {
    const app = appFor(null);
    const res = await request(app).post('/api/admin/mock/wipe');
    expect(res.status).toBe(401);
  });
});
```

### Step 2: Run tests — verify they fail

```bash
cd backend && npx vitest run src/__tests__/mock-players.test.ts
```

Expected: all tests FAIL — the `mockRouter` module doesn't exist yet.

### Step 3: Create the mock router

Create `backend/src/routes/mock.ts` with exactly:

```ts
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { db } from '../db/index.js';
import {
  users,
  games,
  gamePlayers,
  playerGoals,
  mvpVotes,
  seasons,
  inviteTokens,
  recurringSchedules,
  scoreChangeHistory,
  verificationTokens,
} from '../db/schema.js';
import { ne, count } from 'drizzle-orm';
import { isAuthenticated, isAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

export const mockRouter = Router();

// --- POST /api/admin/mock/player ---

const createPlayerSchema = z.object({
  displayName: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 1, { message: 'displayName is required' })
    .refine((s) => s.length <= 100, { message: 'displayName is too long' }),
});

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'player';
}

function randomSuffix(): string {
  // 4 chars from [a-z0-9]
  const bytes = randomBytes(3);
  const hex = bytes.toString('hex'); // 6 hex chars; take 4
  return hex.slice(0, 4);
}

function randomPassword(): string {
  return randomBytes(24).toString('hex');
}

mockRouter.post(
  '/player',
  isAuthenticated,
  isAdmin,
  validate(createPlayerSchema),
  async (req: Request, res: Response) => {
    try {
      const displayName: string = req.body.displayName;
      const email = `${slugify(displayName)}-${randomSuffix()}@demo.local`;
      const passwordHash = await argon2.hash(randomPassword());

      const [created] = await db
        .insert(users)
        .values({
          email,
          displayName,
          passwordHash,
          emailVerified: true,
          role: 'player',
          technique: 3,
          stamina: 3,
          positioning: 3,
        })
        .returning({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        });

      res.status(201).json(created);
    } catch (err) {
      console.error('Error creating mock player:', err);
      res.status(500).json({ message: 'Failed to create mock player' });
    }
  }
);

// --- POST /api/admin/mock/wipe ---

mockRouter.post(
  '/wipe',
  isAuthenticated,
  isAdmin,
  async (req: Request, res: Response) => {
    try {
      const adminId = req.user!.id;

      const counts = await db.transaction(async (tx) => {
        async function countRows(table: any, where?: any): Promise<number> {
          const q = tx.select({ c: count() }).from(table);
          const rows = where ? await q.where(where) : await q;
          return Number(rows[0]?.c ?? 0);
        }

        // Count everything first, then delete children-before-parents.
        const mvpVotesDeleted = await countRows(mvpVotes);
        const playerGoalsDeleted = await countRows(playerGoals);
        const scoreChangesDeleted = await countRows(scoreChangeHistory);
        const gamePlayersDeleted = await countRows(gamePlayers);
        const gamesDeleted = await countRows(games);
        const verificationTokensDeleted = await countRows(verificationTokens);
        const inviteTokensDeleted = await countRows(inviteTokens);
        const schedulesDeleted = await countRows(recurringSchedules);
        const seasonsDeleted = await countRows(seasons);
        const usersDeleted = await countRows(users, ne(users.id, adminId));

        await tx.delete(mvpVotes);
        await tx.delete(playerGoals);
        await tx.delete(scoreChangeHistory);
        await tx.delete(gamePlayers);
        await tx.delete(games);
        await tx.delete(verificationTokens);
        await tx.delete(inviteTokens);
        await tx.delete(recurringSchedules);
        await tx.delete(seasons);
        await tx.delete(users).where(ne(users.id, adminId));

        return {
          usersDeleted,
          gamesDeleted,
          gamePlayersDeleted,
          playerGoalsDeleted,
          mvpVotesDeleted,
          seasonsDeleted,
          inviteTokensDeleted,
          verificationTokensDeleted,
          schedulesDeleted,
          scoreChangesDeleted,
        };
      });

      res.json(counts);
    } catch (err) {
      console.error('Error wiping mock data:', err);
      res.status(500).json({ message: 'Failed to wipe' });
    }
  }
);
```

### Step 4: Mount the router in app.ts

Open `backend/src/app.ts`. Find the imports block near the top and the router-mount block (around line 60-85 based on prior exploration). Add:

- In the imports section (near the other `routes/*.js` imports):
  ```ts
  import { mockRouter } from './routes/mock.js';
  ```
- In the router mounts section (right after the `app.use('/api/admin', adminRouter);` line):
  ```ts
  app.use('/api/admin/mock', mockRouter);
  ```

### Step 5: Run tests — verify they pass

```bash
cd backend && npx vitest run src/__tests__/mock-players.test.ts
```

Expected: all 11 tests PASS.

If any test fails because the Drizzle `.returning()` or delete-row-count semantics don't match the proxy mock, adjust the test's `mockDbResponses` to return the expected shape — but do NOT change the router behavior unless the failure reveals a real bug.

### Step 6: Commit

```bash
git add backend/src/routes/mock.ts backend/src/__tests__/mock-players.test.ts backend/src/app.ts
git commit -m "feat(mock): admin endpoints for creating mock players and wiping non-admin data"
```

---

## Task 2: Frontend API client

**Files:**
- Modify: `frontend/src/lib/api/client.ts`

### Step 1: Add types and methods

In `frontend/src/lib/api/client.ts`, find the `RatingField` type alias (added in the rating system work, around line 160). Right after it, add:

```ts
export interface MockPlayerCreated {
  id: number;
  displayName: string;
  email: string;
}

export interface WipeResult {
  usersDeleted: number;
  gamesDeleted: number;
  gamePlayersDeleted: number;
  playerGoalsDeleted: number;
  mvpVotesDeleted: number;
  seasonsDeleted: number;
  inviteTokensDeleted: number;
  verificationTokensDeleted: number;
  schedulesDeleted: number;
  scoreChangesDeleted: number;
}
```

In the exported `api` object, find the `updateRating` method and add these two methods right after it:

```ts
  createMockPlayer: (displayName: string) =>
    apiFetch<MockPlayerCreated>('/admin/mock/player', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    }),

  wipeMockData: () =>
    apiFetch<WipeResult>('/admin/mock/wipe', {
      method: 'POST',
    }),
```

### Step 2: Type-check the frontend

```bash
cd frontend && npx svelte-check 2>&1 | tail -10
```

Expected: 0 new errors. Pre-existing warnings in other files are OK.

### Step 3: Commit

```bash
git add frontend/src/lib/api/client.ts
git commit -m "feat(client): add createMockPlayer and wipeMockData API methods"
```

---

## Task 3: Frontend /admin/mock page

**Files:**
- Create: `frontend/src/routes/admin/mock/+page.svelte`

### Step 1: Create the page

Create `frontend/src/routes/admin/mock/+page.svelte` with exactly:

```svelte
<script lang="ts">
  import { api } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let name = $state('');
  let creating = $state(false);
  let wiping = $state(false);

  let canCreate = $derived(name.trim().length > 0 && !creating);

  async function create() {
    if (!canCreate) return;
    const trimmed = name.trim();
    creating = true;
    try {
      await api.createMockPlayer(trimmed);
      showToast(`Jugador creado: ${trimmed}`, 'success');
      name = '';
    } catch {
      showToast('No se pudo crear el jugador', 'error');
    } finally {
      creating = false;
    }
  }

  async function wipe() {
    if (!confirm('Esta acción no se puede deshacer. ¿Continuar?')) return;
    wiping = true;
    try {
      const r = await api.wipeMockData();
      showToast(
        `Borrado: ${r.usersDeleted} usuarios, ${r.gamesDeleted} partidos, ${r.gamePlayersDeleted} asignaciones`,
        'success'
      );
    } catch {
      showToast('No se pudo limpiar', 'error');
    } finally {
      wiping = false;
    }
  }
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    <h1 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Jugadores de prueba</h1>

    <!-- Create player -->
    <div class="mb-4 p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      <h2 class="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Crear jugador de prueba</h2>
      <form
        onsubmit={(e) => { e.preventDefault(); create(); }}
        class="flex gap-2"
      >
        <input
          type="text"
          bind:value={name}
          placeholder="Nombre del jugador"
          maxlength="100"
          class="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
        />
        <button
          type="submit"
          disabled={!canCreate}
          class="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-shrink-0 bg-green-600 dark:bg-green-700 text-white hover:bg-green-700 dark:hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {creating ? 'Creando...' : 'Crear jugador'}
        </button>
      </form>
    </div>

    <!-- Wipe data -->
    <div class="p-4 bg-white dark:bg-gray-800 rounded-lg border border-red-200 dark:border-red-900">
      <h2 class="text-sm font-semibold text-red-700 dark:text-red-400 mb-2">⚠ Limpiar datos de prueba</h2>
      <p class="text-xs text-gray-600 dark:text-gray-400 mb-3">
        Elimina todos los usuarios (excepto tu cuenta), partidos, goles, votos, temporadas, horarios y tokens. Tu cuenta admin permanece.
      </p>
      <div class="flex justify-end">
        <button
          type="button"
          onclick={wipe}
          disabled={wiping}
          class="px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-red-600 dark:bg-red-700 text-white hover:bg-red-700 dark:hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {wiping ? 'Limpiando...' : 'Limpiar todo'}
        </button>
      </div>
    </div>
  </div>
</div>
```

### Step 2: Type-check

```bash
cd frontend && npx svelte-check 2>&1 | tail -10
```

Expected: 0 new errors.

### Step 3: Commit

```bash
git add frontend/src/routes/admin/mock/+page.svelte
git commit -m "feat(mock): admin page at /admin/mock with create-player form and wipe card"
```

---

## Task 4: NavBar link

**Files:**
- Modify: `frontend/src/lib/components/NavBar.svelte`

### Step 1: Add desktop link

In `frontend/src/lib/components/NavBar.svelte`, find the desktop admin block (the one that now has the `Valoraciones` link at `/admin/ratings`, added earlier). Right after that `</a>` (for Valoraciones), insert:

```svelte
          <a
            href="/admin/mock"
            class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/admin/mock') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores de prueba
          </a>
```

### Step 2: Add mobile link

Still in `NavBar.svelte`, find the mobile admin block (similar shape, with `onclick={() => mobileMenuOpen = false}`). Right after the Valoraciones mobile link, insert:

```svelte
          <a
            href="/admin/mock"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/admin/mock') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores de prueba
          </a>
```

### Step 3: Type-check

```bash
cd frontend && npx svelte-check 2>&1 | tail -10
```

Expected: 0 new errors.

### Step 4: Smoke-test in browser

Start both dev servers. Log in as admin:

1. Desktop: NavBar shows "Jugadores de prueba" between "Valoraciones" and "Enlace de invitación"
2. Click it → lands at `/admin/mock` with the create form + wipe card
3. Type "Diego", click Crear jugador → toast appears, input clears
4. Navigate to `/admin/ratings` → Diego appears in the player list (default ratings 3/3/3)
5. Open an upcoming game as admin, click "Agregar jugador" → Diego appears in the searchable add-player modal (because emailVerified=true)
6. Navigate back to `/admin/mock`, click Limpiar todo → confirm dialog → toast with deletion counts
7. `/admin/ratings` now shows only the admin user

If any step fails, fix inline and note what was wrong in the commit.

### Step 5: Commit

```bash
git add frontend/src/lib/components/NavBar.svelte
git commit -m "feat(navbar): link mock players admin page"
```

---

## Done criteria

- `POST /api/admin/mock/player` creates a user with `emailVerified: true`, default ratings 3/3/3, generated `@demo.local` email, random unusable password hash
- `POST /api/admin/mock/wipe` deletes all non-admin users + games + games-related tables + tokens + schedules, preserves current admin
- `/admin/mock` page renders create form + wipe card
- NavBar "Jugadores de prueba" link visible to admins (desktop + mobile)
- 11 backend tests pass
- Manual smoke test: create Diego → appears in ratings list → appears in add-player modal for a game → wipe → only admin remains
