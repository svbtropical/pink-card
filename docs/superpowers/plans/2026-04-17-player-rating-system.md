# Player Rating System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single 1–3 `users.tier` with three 1–5 sub-ratings (`technique`, `stamina`, `positioning`) whose average is a computed `globalRating`. Admin-only, never exposed to players.

**Architecture:** Drop old column, add three new integer columns with default `3`. Backend returns computed `globalRating` (2-decimal float) in all admin responses. Frontend shows three clickable star rows per player plus a read-only fractional-star + numeric global. Team balancer uses `globalRating` for greedy assignment; `spreadWeakPlayers` post-pass is removed.

**Tech Stack:** SQLite + Drizzle ORM 0.45 (`@libsql/client`), Express 5, Zod 4, Svelte 5 runes, SvelteKit, Tailwind v4, Vitest.

**Spec:** [2026-04-17-player-rating-system-design.md](../specs/2026-04-17-player-rating-system-design.md)

---

## File Map

**Backend (modify):**
- `backend/src/db/schema.ts` — drop `tier`, add `technique`, `stamina`, `positioning`
- `backend/src/db/migrations/*.sql` — new generated migration file
- `backend/src/routes/admin.ts` — replace `tierSchema` + `/tiers` endpoints with `ratingSchema` + `/ratings` endpoints
- `backend/src/routes/teams.ts` — update column selects in `GET /teams` and confirmed-players fetch in `POST /teams`
- `backend/src/services/teams.ts` — rewrite `generateBalancedTeams` to use `globalRating`, remove `spreadWeakPlayers`

**Backend (tests):**
- `backend/src/__tests__/tiers.test.ts` → rename to `ratings.test.ts` and rewrite
- `backend/src/__tests__/teams.test.ts` — update fixtures to use sub-rating shape

**Frontend (move/rename/replace):**
- `frontend/src/lib/components/TierManager.svelte` → `RatingManager.svelte` (full rewrite)
- `frontend/src/routes/admin/tiers/+page.svelte` → `frontend/src/routes/admin/ratings/+page.svelte` (rename + update import)
- `frontend/src/lib/components/NavBar.svelte` — update 2 admin links (desktop + mobile)
- `frontend/src/lib/api/client.ts` — replace `TierPlayer`/`getTiers`/`updateTier` with `RatingPlayer`/`getRatings`/`updateRating`

---

## Task 1: Schema migration

**Files:**
- Modify: `backend/src/db/schema.ts:15`
- Generate: `backend/src/db/migrations/<next>_*.sql`

- [ ] **Step 1: Update schema.ts**

Replace line 15 (`tier: integer('tier').notNull().default(2),`) with three new columns:

```ts
  technique: integer('technique').notNull().default(3),
  stamina: integer('stamina').notNull().default(3),
  positioning: integer('positioning').notNull().default(3),
```

- [ ] **Step 2: Generate the migration**

Run from `backend/`:

```bash
cd backend && npm run db:generate
```

Expected: a new file appears at `backend/src/db/migrations/0001_*.sql` containing `ALTER TABLE users DROP COLUMN tier;` and three `ALTER TABLE users ADD COLUMN ...` statements (or equivalent SQLite table-rebuild via `drizzle-kit`'s SQLite strategy — both acceptable; don't hand-edit).

If drizzle-kit interactively prompts about column changes, choose **"create column"** for each new column and **"drop column"** for `tier`.

- [ ] **Step 3: Apply the migration to local dev DB**

```bash
cd backend && npm run db:migrate
```

Expected: no errors. If the dev DB has existing user rows, they get default `3` for all three new fields.

- [ ] **Step 4: Commit**

```bash
git add backend/src/db/schema.ts backend/src/db/migrations/
git commit -m "feat(schema): replace users.tier with technique/stamina/positioning"
```

---

## Task 2: Rewrite admin ratings endpoints (TDD)

**Files:**
- Rename: `backend/src/__tests__/tiers.test.ts` → `backend/src/__tests__/ratings.test.ts`
- Modify: `backend/src/routes/admin.ts:47-102` (the "Tier Management" section)

- [ ] **Step 1: Rename the test file**

```bash
git mv backend/src/__tests__/tiers.test.ts backend/src/__tests__/ratings.test.ts
```

- [ ] **Step 2: Rewrite the "Tier Management Endpoints" describe block**

Open `backend/src/__tests__/ratings.test.ts`. Keep the entire mock setup (lines 1-72) and the "Tier Stripping Security" describe block (lines 151-233) **unchanged for now** — Task 3 handles that.

**Replace** the `describe('Tier Management Endpoints', ...)` block (lines 74-149) with:

```ts
describe('Rating Management Endpoints', () => {
  let adminRouter: any;

  beforeAll(async () => {
    const mod = await import('../routes/admin.js');
    adminRouter = mod.adminRouter;
  });

  beforeEach(() => {
    dbCalls = [];
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User>) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/admin', adminRouter);
    return testApp;
  }

  it('GET /api/admin/ratings returns all users with sub-ratings and globalRating (admin-only)', async () => {
    mockDbResponses = [
      [
        { id: 1, displayName: 'Alice', avatarUrl: null, technique: 5, stamina: 4, positioning: 3 },
        { id: 2, displayName: 'Bob', avatarUrl: null, technique: 2, stamina: 2, positioning: 2 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app).get('/api/admin/ratings');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
    expect(res.body[0]).toMatchObject({
      id: 1, technique: 5, stamina: 4, positioning: 3, globalRating: 4.00,
    });
    expect(res.body[1].globalRating).toBe(2.00);
  });

  it('GET /api/admin/ratings returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app).get('/api/admin/ratings');
    expect(res.status).toBe(403);
  });

  it('PUT /api/admin/ratings/:userId updates a single sub-rating and returns globalRating', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, technique: 5, stamina: 2, positioning: 2 }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 2, technique: 5, stamina: 2, positioning: 2, globalRating: 3.00,
    });
  });

  it('PUT /api/admin/ratings/:userId accepts multiple fields in one request', async () => {
    mockDbResponses = [
      [{ id: 2, displayName: 'Bob', avatarUrl: null, technique: 4, stamina: 4, positioning: 4 }],
    ];

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 4, stamina: 4, positioning: 4 });

    expect(res.status).toBe(200);
    expect(res.body.globalRating).toBe(4.00);
  });

  it('PUT /api/admin/ratings/:userId rejects values outside 1-5', async () => {
    const app = appFor(adminUser);

    const tooHigh = await request(app).put('/api/admin/ratings/2').send({ technique: 6 });
    expect(tooHigh.status).toBe(400);

    const tooLow = await request(app).put('/api/admin/ratings/2').send({ stamina: 0 });
    expect(tooLow.status).toBe(400);

    const notInt = await request(app).put('/api/admin/ratings/2').send({ positioning: 3.5 });
    expect(notInt.status).toBe(400);
  });

  it('PUT /api/admin/ratings/:userId rejects empty body', async () => {
    const app = appFor(adminUser);
    const res = await request(app).put('/api/admin/ratings/2').send({});
    expect(res.status).toBe(400);
  });

  it('PUT /api/admin/ratings/:userId returns 403 for non-admin', async () => {
    const app = appFor(playerUser);
    const res = await request(app)
      .put('/api/admin/ratings/2')
      .send({ technique: 3 });
    expect(res.status).toBe(403);
  });

  it('PUT /api/admin/ratings/:userId returns 404 when user does not exist', async () => {
    mockDbResponses = [[]]; // update returning nothing

    const app = appFor(adminUser);
    const res = await request(app)
      .put('/api/admin/ratings/999')
      .send({ technique: 3 });

    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 3: Run tests, verify the Rating block fails**

```bash
cd backend && npx vitest run src/__tests__/ratings.test.ts
```

Expected: all tests in `Rating Management Endpoints` describe block **FAIL** (endpoints don't exist yet). The `Tier Stripping Security` block will still pass against the old code — that's fine, Task 3 will address it.

- [ ] **Step 4: Rewrite the Tier Management section of admin.ts**

Open `backend/src/routes/admin.ts`. Replace lines 47-102 (the entire `// --- Tier Management ---` block, from the comment through the `PUT /tiers/:userId` handler closing brace) with:

```ts
// --- Rating Management ---

const ratingSchema = z
  .object({
    technique: z.number().int().min(1).max(5).optional(),
    stamina: z.number().int().min(1).max(5).optional(),
    positioning: z.number().int().min(1).max(5).optional(),
  })
  .refine(
    (data) => data.technique !== undefined || data.stamina !== undefined || data.positioning !== undefined,
    { message: 'At least one of technique, stamina, or positioning must be provided' }
  );

function computeGlobalRating(technique: number, stamina: number, positioning: number): number {
  return Math.round(((technique + stamina + positioning) / 3) * 100) / 100;
}

// GET /api/admin/ratings -- list all users with rating data (admin only)
adminRouter.get('/ratings', isAuthenticated, isAdmin, async (_req: Request, res: Response) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        technique: users.technique,
        stamina: users.stamina,
        positioning: users.positioning,
      })
      .from(users);

    res.json(
      allUsers.map((u) => ({
        ...u,
        globalRating: computeGlobalRating(u.technique, u.stamina, u.positioning),
      }))
    );
  } catch (err) {
    console.error('Error fetching ratings:', err);
    res.status(500).json({ message: 'Failed to fetch ratings' });
  }
});

// PUT /api/admin/ratings/:userId -- partial update of rating fields (admin only)
adminRouter.put('/ratings/:userId', isAuthenticated, isAdmin, validate(ratingSchema), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.userId as string, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const updates: Partial<{ technique: number; stamina: number; positioning: number }> = {};
    if (req.body.technique !== undefined) updates.technique = req.body.technique;
    if (req.body.stamina !== undefined) updates.stamina = req.body.stamina;
    if (req.body.positioning !== undefined) updates.positioning = req.body.positioning;

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: updated.id,
      displayName: updated.displayName,
      avatarUrl: updated.avatarUrl,
      technique: updated.technique,
      stamina: updated.stamina,
      positioning: updated.positioning,
      globalRating: computeGlobalRating(updated.technique, updated.stamina, updated.positioning),
    });
  } catch (err) {
    console.error('Error updating rating:', err);
    res.status(500).json({ message: 'Failed to update rating' });
  }
});
```

- [ ] **Step 5: Run tests, verify passing**

```bash
cd backend && npx vitest run src/__tests__/ratings.test.ts -t "Rating Management"
```

Expected: all 8 tests in `Rating Management Endpoints` **PASS**.

- [ ] **Step 6: Commit**

```bash
git add backend/src/routes/admin.ts backend/src/__tests__/ratings.test.ts
git rm backend/src/__tests__/tiers.test.ts 2>/dev/null || true  # already renamed via git mv
git commit -m "feat(admin): replace tier endpoints with three-dimensional rating endpoints"
```

---

## Task 3: Update tier-stripping tests and teams route (TDD)

**Files:**
- Modify: `backend/src/__tests__/ratings.test.ts` (the `Tier Stripping Security` describe block — rename describe + update assertions)
- Modify: `backend/src/routes/teams.ts:47-50, 216, 234, 246-251`

- [ ] **Step 1: Update the security describe block**

In `backend/src/__tests__/ratings.test.ts`, replace the `describe('Tier Stripping Security', ...)` block (entire block starting around line 151) with the block below. This renames it, updates fixtures to use the new columns, and adds assertions that all four admin-only fields are stripped for non-admin.

```ts
describe('Rating Stripping Security', () => {
  let gamesRouter: any;
  let rosterRouter: any;
  let teamsRouter: any;

  beforeAll(async () => {
    const gamesMod = await import('../routes/games.js');
    gamesRouter = gamesMod.gamesRouter;
    const rosterMod = await import('../routes/roster.js');
    rosterRouter = rosterMod.rosterRouter;
    const teamsMod = await import('../routes/teams.js');
    teamsRouter = teamsMod.teamsRouter;
  });

  beforeEach(() => {
    dbCalls = [];
    mockDbResponses = [];
    responseIndex = 0;
  });

  function appFor(user: Partial<Express.User>) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(mockAuth(user));
    testApp.use('/api/games', gamesRouter);
    testApp.use('/api/games', rosterRouter);
    testApp.use('/api/games', teamsRouter);
    return testApp;
  }

  it('GET /api/games/:id does NOT include any rating fields in confirmedPlayers for non-admin', async () => {
    const gameData = {
      id: 1, createdBy: 1, date: new Date(Date.now() + 86400000).toISOString(),
      location: 'Field', format: '5v5', category: 'training',
      maxPlayers: 12, status: 'upcoming', scoreHome: null, scoreAway: null,
      result: null, captainHomeId: null, captainAwayId: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };

    mockDbResponses = [
      [gameData],
      [{ confirmedCount: 2 }],
      [{ waitlistCount: 0 }],
      [
        { id: 10, displayName: 'Alice', avatarUrl: null, bringingBall: false, joinedAt: '2026-01-01' },
        { id: 11, displayName: 'Bob', avatarUrl: null, bringingBall: true, joinedAt: '2026-01-02' },
      ],
      [],
      [],
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1');

    expect(res.status).toBe(200);
    for (const player of res.body.confirmedPlayers) {
      expect(player).not.toHaveProperty('technique');
      expect(player).not.toHaveProperty('stamina');
      expect(player).not.toHaveProperty('positioning');
      expect(player).not.toHaveProperty('globalRating');
      expect(player).not.toHaveProperty('tier');
    }
  });

  it('GET /api/games/:id/teams strips all rating fields for non-admin', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }],
      [
        { userId: 10, displayName: 'Alice', avatarUrl: null, team: 'A', technique: 5, stamina: 4, positioning: 3 },
        { userId: 11, displayName: 'Bob', avatarUrl: null, team: 'A', technique: 2, stamina: 2, positioning: 2 },
      ],
      [
        { userId: 12, displayName: 'Carol', avatarUrl: null, team: 'B', technique: 3, stamina: 3, positioning: 3 },
      ],
    ];

    const app = appFor(playerUser);
    const res = await request(app).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    for (const player of [...res.body.teamA, ...res.body.teamB]) {
      expect(player).not.toHaveProperty('technique');
      expect(player).not.toHaveProperty('stamina');
      expect(player).not.toHaveProperty('positioning');
      expect(player).not.toHaveProperty('globalRating');
    }
  });

  it('GET /api/games/:id/teams includes all rating fields for admin', async () => {
    mockDbResponses = [
      [{ id: 1, status: 'upcoming' }],
      [
        { userId: 10, displayName: 'Alice', avatarUrl: null, team: 'A', technique: 5, stamina: 4, positioning: 3 },
      ],
      [
        { userId: 12, displayName: 'Carol', avatarUrl: null, team: 'B', technique: 3, stamina: 3, positioning: 3 },
      ],
    ];

    const app = appFor(adminUser);
    const res = await request(app).get('/api/games/1/teams');

    expect(res.status).toBe(200);
    expect(res.body.teamA[0]).toMatchObject({
      technique: 5, stamina: 4, positioning: 3, globalRating: 4.00,
    });
    expect(res.body.teamB[0]).toMatchObject({
      technique: 3, stamina: 3, positioning: 3, globalRating: 3.00,
    });
  });
});
```

- [ ] **Step 2: Run the security tests, verify they fail**

```bash
cd backend && npx vitest run src/__tests__/ratings.test.ts -t "Rating Stripping"
```

Expected: the two new/updated tests **FAIL** (still references `tier`, doesn't return new fields).

- [ ] **Step 3: Update teams.ts route — confirmed-players fetch**

In `backend/src/routes/teams.ts`, replace lines 46-58 (`// Get confirmed players with tier data` block) with:

```ts
    // Get confirmed players with rating data
    const confirmedPlayers = await db
      .select({
        userId: gamePlayers.userId,
        technique: users.technique,
        stamina: users.stamina,
        positioning: users.positioning,
      })
      .from(gamePlayers)
      .innerJoin(users, eq(gamePlayers.userId, users.id))
      .where(
        and(
          eq(gamePlayers.gameId, gameId),
          eq(gamePlayers.status, 'confirmed')
        )
      );
```

And update line 71 (where the balanced `players` array is built) from:

```ts
      const players = confirmedPlayers.map(p => ({ id: p.userId, tier: p.tier }));
```

To:

```ts
      const players = confirmedPlayers.map(p => ({
        id: p.userId,
        technique: p.technique,
        stamina: p.stamina,
        positioning: p.positioning,
      }));
```

- [ ] **Step 4: Update teams.ts route — GET /teams response**

In the same file, update both team-player select blocks (lines ~210-225 for team A and ~228-243 for team B). Replace `...(isAdminUser ? { tier: users.tier } : {})` with the three new fields:

```ts
        ...(isAdminUser ? {
          technique: users.technique,
          stamina: users.stamina,
          positioning: users.positioning,
        } : {}),
```

Apply to both team A and team B selects.

Then replace the `normalize` helper (lines 246-251) with:

```ts
    // Normalize response: rename userId→id, attach globalRating for admin, strip rating fields for non-admin
    const normalize = (players: any[]) =>
      players.map(({ userId, technique, stamina, positioning, ...rest }) => ({
        id: userId,
        ...rest,
        ...(isAdminUser ? {
          technique,
          stamina,
          positioning,
          globalRating: Math.round(((technique + stamina + positioning) / 3) * 100) / 100,
        } : {}),
      }));
```

- [ ] **Step 5: Run security tests, verify passing**

```bash
cd backend && npx vitest run src/__tests__/ratings.test.ts
```

Expected: all tests in the file **PASS** (Rating Management + Rating Stripping Security).

- [ ] **Step 6: Commit**

```bash
git add backend/src/routes/teams.ts backend/src/__tests__/ratings.test.ts
git commit -m "feat(teams): return three sub-ratings + globalRating for admin; strip all four for non-admin"
```

---

## Task 4: Rewrite team balancer (TDD)

**Files:**
- Modify: `backend/src/__tests__/teams.test.ts` (algorithm tests + endpoint fixtures)
- Modify: `backend/src/services/teams.ts` (whole file)

- [ ] **Step 1: Update algorithm tests**

In `backend/src/__tests__/teams.test.ts`, replace the "produces balanced teams with similar mean tier rating" test (lines 104-120) and "handles odd player counts" test (lines 122-132) with:

```ts
  it('produces balanced teams with similar globalRating (diff < 0.5)', () => {
    const players = [
      { id: 1, technique: 5, stamina: 5, positioning: 5 }, // global 5.00
      { id: 2, technique: 5, stamina: 5, positioning: 5 }, // global 5.00
      { id: 3, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
      { id: 4, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
      { id: 5, technique: 1, stamina: 1, positioning: 1 }, // global 1.00
      { id: 6, technique: 1, stamina: 1, positioning: 1 }, // global 1.00
    ];
    const [teamA, teamB] = generateBalancedTeams(players);

    const allIds = [...teamA.map((p: any) => p.id), ...teamB.map((p: any) => p.id)].sort();
    expect(allIds).toEqual([1, 2, 3, 4, 5, 6]);

    const globalOf = (p: any) => (p.technique + p.stamina + p.positioning) / 3;
    const meanA = teamA.reduce((s: number, p: any) => s + globalOf(p), 0) / teamA.length;
    const meanB = teamB.reduce((s: number, p: any) => s + globalOf(p), 0) / teamB.length;
    expect(Math.abs(meanA - meanB)).toBeLessThan(0.5);
  });

  it('handles odd player counts (uneven split)', () => {
    const players = [
      { id: 1, technique: 5, stamina: 5, positioning: 5 },
      { id: 2, technique: 3, stamina: 3, positioning: 3 },
      { id: 3, technique: 3, stamina: 3, positioning: 3 },
      { id: 4, technique: 1, stamina: 1, positioning: 1 },
      { id: 5, technique: 1, stamina: 1, positioning: 1 },
    ];
    const [teamA, teamB] = generateBalancedTeams(players);
    expect(teamA.length).toBe(3);
    expect(teamB.length).toBe(2);
    expect([...teamA.map((p: any) => p.id), ...teamB.map((p: any) => p.id)].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('treats players with same globalRating but different sub-ratings interchangeably', () => {
    // Both players have global 3.00 but decomposed differently
    const players = [
      { id: 1, technique: 5, stamina: 2, positioning: 2 }, // global 3.00
      { id: 2, technique: 2, stamina: 5, positioning: 2 }, // global 3.00
      { id: 3, technique: 2, stamina: 2, positioning: 5 }, // global 3.00
      { id: 4, technique: 3, stamina: 3, positioning: 3 }, // global 3.00
    ];
    const [teamA, teamB] = generateBalancedTeams(players);
    expect(teamA.length).toBe(2);
    expect(teamB.length).toBe(2);

    const globalOf = (p: any) => (p.technique + p.stamina + p.positioning) / 3;
    const sumA = teamA.reduce((s: number, p: any) => s + globalOf(p), 0);
    const sumB = teamB.reduce((s: number, p: any) => s + globalOf(p), 0);
    expect(sumA).toBe(sumB); // both teams sum to 6.00 (= 2 × 3.00)
  });
```

- [ ] **Step 2: Update endpoint fixtures in teams.test.ts**

In the same file, update the two `Team Generation Endpoints` tests that mock confirmed-player rows (lines 165-207). Replace each `{ userId: N, tier: M }` object with the sub-rating shape.

For the `mode=random` test (around line 169-172), replace:
```ts
      [ // confirmed players joined with user tier data
        { userId: 10, tier: 2 }, { userId: 11, tier: 2 },
        { userId: 12, tier: 2 }, { userId: 13, tier: 2 },
      ],
```
With:
```ts
      [ // confirmed players joined with user rating data
        { userId: 10, technique: 2, stamina: 2, positioning: 2 },
        { userId: 11, technique: 2, stamina: 2, positioning: 2 },
        { userId: 12, technique: 2, stamina: 2, positioning: 2 },
        { userId: 13, technique: 2, stamina: 2, positioning: 2 },
      ],
```

For the `mode=balanced` test (around line 190-194), replace:
```ts
      [
        { userId: 10, tier: 3 }, { userId: 11, tier: 3 },
        { userId: 12, tier: 1 }, { userId: 13, tier: 1 },
      ],
```
With:
```ts
      [
        { userId: 10, technique: 5, stamina: 5, positioning: 5 },
        { userId: 11, technique: 5, stamina: 5, positioning: 5 },
        { userId: 12, technique: 1, stamina: 1, positioning: 1 },
        { userId: 13, technique: 1, stamina: 1, positioning: 1 },
      ],
```

For the "fewer than 4 players" test (around line 212), replace:
```ts
      [{ userId: 10, tier: 2 }, { userId: 11, tier: 2 }],
```
With:
```ts
      [
        { userId: 10, technique: 2, stamina: 2, positioning: 2 },
        { userId: 11, technique: 2, stamina: 2, positioning: 2 },
      ],
```

- [ ] **Step 3: Run tests, verify failures**

```bash
cd backend && npx vitest run src/__tests__/teams.test.ts
```

Expected: the updated algorithm tests **FAIL** with a type/shape error (the service still expects `tier`). The endpoint tests may pass or fail depending on how the proxy mock handles extra fields — the important failures are in `Team Generation Algorithms`.

- [ ] **Step 4: Rewrite services/teams.ts**

Replace the entire contents of `backend/src/services/teams.ts` with:

```ts
/**
 * Team generation algorithms.
 * - generateRandomTeams: Fisher-Yates shuffle, split at ceil(N/2).
 * - generateBalancedTeams: Shuffle, sort by globalRating desc, greedy assign
 *   to minimize mean globalRating difference between teams.
 */

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function generateRandomTeams(playerIds: number[]): [number[], number[]] {
  const shuffled = shuffle(playerIds);
  const mid = Math.ceil(shuffled.length / 2);
  return [shuffled.slice(0, mid), shuffled.slice(mid)];
}

export type RatedPlayer = {
  id: number;
  technique: number;
  stamina: number;
  positioning: number;
};

function globalRatingOf(p: RatedPlayer): number {
  return (p.technique + p.stamina + p.positioning) / 3;
}

/**
 * Generate balanced teams minimizing mean globalRating difference.
 * Algorithm: shuffle for randomness among same-rating players, sort by
 * globalRating descending, then greedily assign each player to the team
 * with lower total globalRating (smaller team on tie).
 */
export function generateBalancedTeams(
  players: RatedPlayer[]
): [RatedPlayer[], RatedPlayer[]] {
  const shuffled = shuffle(players);
  const sorted = shuffled.sort((a, b) => globalRatingOf(b) - globalRatingOf(a));

  const teamA: RatedPlayer[] = [];
  const teamB: RatedPlayer[] = [];
  let sumA = 0;
  let sumB = 0;

  const targetSizeA = Math.ceil(players.length / 2);

  for (const player of sorted) {
    const g = globalRatingOf(player);
    if (teamA.length >= targetSizeA) {
      teamB.push(player);
      sumB += g;
    } else if (teamB.length >= players.length - targetSizeA) {
      teamA.push(player);
      sumA += g;
    } else {
      if (sumA < sumB || (sumA === sumB && teamA.length <= teamB.length)) {
        teamA.push(player);
        sumA += g;
      } else {
        teamB.push(player);
        sumB += g;
      }
    }
  }

  return [teamA, teamB];
}
```

- [ ] **Step 5: Run the full test suite**

```bash
cd backend && npm test
```

Expected: **all tests pass**. The removed `spreadWeakPlayers` function has no dedicated tests so nothing else should break.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/teams.ts backend/src/__tests__/teams.test.ts
git commit -m "feat(balancer): use globalRating for greedy team assignment; remove spreadWeakPlayers"
```

---

## Task 5: Update frontend API client

**Files:**
- Modify: `frontend/src/lib/api/client.ts:152-157, 378-385`

- [ ] **Step 1: Replace the TierPlayer interface**

In `frontend/src/lib/api/client.ts`, replace lines 152-157 (the `TierPlayer` interface) with:

```ts
export interface RatingPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  technique: number;
  stamina: number;
  positioning: number;
  globalRating: number;
}

export type RatingField = 'technique' | 'stamina' | 'positioning';
```

- [ ] **Step 2: Replace the API methods**

Find the `getTiers` and `updateTier` entries (around lines 378-385 in the exported `api` object). Replace with:

```ts
  getRatings: () =>
    apiFetch<RatingPlayer[]>('/admin/ratings'),

  updateRating: (userId: number, field: RatingField, value: number) =>
    apiFetch<RatingPlayer>(`/admin/ratings/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ [field]: value }),
    }),
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/api/client.ts
git commit -m "feat(client): replace TierPlayer API with RatingPlayer (three sub-ratings + globalRating)"
```

Note: this will break the `TierManager.svelte` import at compile time — fixed in Task 6.

---

## Task 6: Create RatingManager component

**Files:**
- Create: `frontend/src/lib/components/RatingManager.svelte`
- Delete: `frontend/src/lib/components/TierManager.svelte`

- [ ] **Step 1: Create RatingManager.svelte**

Create the new file with the full contents below:

```svelte
<script lang="ts">
  import { api, type RatingPlayer, type RatingField } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let players = $state<RatingPlayer[]>([]);
  let loading = $state(true);
  let search = $state('');

  let filtered = $derived(
    search.trim()
      ? players.filter(p => p.displayName.toLowerCase().includes(search.toLowerCase()))
      : players
  );

  const dimensions: { field: RatingField; label: string }[] = [
    { field: 'technique', label: 'Técnica' },
    { field: 'stamina', label: 'Físico' },
    { field: 'positioning', label: 'Posicionamiento' },
  ];

  function computeGlobal(p: RatingPlayer): number {
    return Math.round(((p.technique + p.stamina + p.positioning) / 3) * 100) / 100;
  }

  onMount(async () => {
    try {
      players = await api.getRatings();
    } catch (e) {
      showToast('No se pudieron cargar las valoraciones', 'error');
    } finally {
      loading = false;
    }
  });

  async function setRating(userId: number, field: RatingField, value: number) {
    const idx = players.findIndex(p => p.id === userId);
    if (idx === -1) return;

    const prev = players[idx][field];
    // Optimistic update
    players[idx] = { ...players[idx], [field]: value };
    players[idx].globalRating = computeGlobal(players[idx]);
    players = [...players];

    try {
      await api.updateRating(userId, field, value);
    } catch {
      // Revert
      players[idx] = { ...players[idx], [field]: prev };
      players[idx].globalRating = computeGlobal(players[idx]);
      players = [...players];
      showToast('No se pudo actualizar la valoración', 'error');
    }
  }
</script>

<div>
  <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Gestionar Valoraciones de Jugadores</h2>

  <!-- Search -->
  <div class="mb-4">
    <input
      type="text"
      bind:value={search}
      placeholder="Buscar jugador..."
      class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
    />
  </div>

  {#if loading}
    <div class="space-y-3">
      {#each Array(5) as _}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 animate-pulse">
          <div class="flex items-center gap-3 mb-2">
            <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
          </div>
          <div class="space-y-2">
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if filtered.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
      {search.trim() ? 'No se encontraron jugadores' : 'No hay jugadores registrados'}
    </p>
  {:else}
    <div class="space-y-2">
      {#each filtered as player (player.id)}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          <!-- Header: avatar + name -->
          <div class="flex items-center gap-3 mb-3">
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-8 h-8 rounded-full object-cover" />
            {:else}
              <div class="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
                <span class="text-sm font-medium text-green-700 dark:text-green-400">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1 truncate">{player.displayName}</span>
          </div>

          <!-- Sub-rating rows -->
          {#each dimensions as { field, label }}
            <div class="flex items-center gap-3 py-1">
              <span class="text-xs text-gray-600 dark:text-gray-400 w-32 flex-shrink-0">{label}</span>
              <div class="flex gap-0.5">
                {#each [1, 2, 3, 4, 5] as star}
                  <button
                    onclick={() => setRating(player.id, field, star)}
                    class="p-0.5 transition-colors"
                    aria-label="{label} nivel {star}"
                  >
                    <svg
                      class="w-5 h-5 {star <= player[field] ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'}"
                      fill={star <= player[field] ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      stroke-width="1.5"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                    </svg>
                  </button>
                {/each}
              </div>
            </div>
          {/each}

          <!-- Global row -->
          <div class="flex items-center gap-3 pt-2 mt-2 border-t border-gray-100 dark:border-gray-700">
            <span class="text-xs font-semibold text-gray-700 dark:text-gray-300 w-32 flex-shrink-0">Global</span>
            <div class="relative inline-flex">
              <!-- Empty layer -->
              <div class="flex gap-0.5">
                {#each [1, 2, 3, 4, 5] as _}
                  <svg class="w-5 h-5 text-gray-300 dark:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                  </svg>
                {/each}
              </div>
              <!-- Filled layer, clipped to globalRating / 5 -->
              <div
                class="absolute inset-0 flex gap-0.5 overflow-hidden"
                style="width: {(player.globalRating / 5) * 100}%;"
              >
                {#each [1, 2, 3, 4, 5] as _}
                  <svg class="w-5 h-5 text-amber-400 flex-shrink-0" fill="currentColor" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                  </svg>
                {/each}
              </div>
            </div>
            <span class="text-xs font-medium text-gray-700 dark:text-gray-300 tabular-nums">{player.globalRating.toFixed(2)} / 5</span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
```

- [ ] **Step 2: Delete TierManager.svelte**

```bash
git rm frontend/src/lib/components/TierManager.svelte
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/components/RatingManager.svelte
git commit -m "feat(ui): add RatingManager with three star rows + fractional global"
```

---

## Task 7: Move admin route to /admin/ratings

**Files:**
- Create: `frontend/src/routes/admin/ratings/+page.svelte`
- Delete: `frontend/src/routes/admin/tiers/+page.svelte` (and empty parent dir)

- [ ] **Step 1: Create the new page**

Create `frontend/src/routes/admin/ratings/+page.svelte`:

```svelte
<script lang="ts">
  import RatingManager from '$lib/components/RatingManager.svelte';
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    <RatingManager />
  </div>
</div>
```

- [ ] **Step 2: Delete the old route**

```bash
git rm frontend/src/routes/admin/tiers/+page.svelte
rmdir frontend/src/routes/admin/tiers 2>/dev/null || true
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/routes/admin/ratings/+page.svelte
git commit -m "feat(routes): move /admin/tiers to /admin/ratings"
```

---

## Task 8: Update NavBar admin links

**Files:**
- Modify: `frontend/src/lib/components/NavBar.svelte:83-87` (desktop), `184-189` (mobile)

- [ ] **Step 1: Update desktop link**

In `frontend/src/lib/components/NavBar.svelte`, find the desktop admin block (lines 82-87). Replace both `/admin/tiers` occurrences with `/admin/ratings`, and replace `Niveles` with `Valoraciones`:

```svelte
          <a
            href="/admin/ratings"
            class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/admin/ratings') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Valoraciones
          </a>
```

- [ ] **Step 2: Update mobile link**

In the same file, find the mobile admin block (lines 183-189). Replace both `/admin/tiers` with `/admin/ratings`, and `Niveles` with `Valoraciones`:

```svelte
          <a
            href="/admin/ratings"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/admin/ratings') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Valoraciones
          </a>
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/components/NavBar.svelte
git commit -m "feat(navbar): link admin ratings page with Spanish label"
```

---

## Task 9: Full verification

- [ ] **Step 1: Run backend test suite**

```bash
cd backend && npm test
```

Expected: all tests pass. If any test references `tier` or `TierPlayer`, investigate and fix.

- [ ] **Step 2: Grep for stragglers**

From repo root:

```bash
cd "C:/Code/myStuff/partio_a_do_gole"
```

Use the Grep tool (not shell) to search for any remaining `tier`/`Tier`/`TierPlayer`/`spreadWeakPlayers` references across `backend/src` and `frontend/src`. Any hit outside docs/ or node_modules is a leftover to fix.

Expected results:
- zero matches for `TierPlayer`, `TierManager`, `getTiers`, `updateTier`, `spreadWeakPlayers`
- zero matches for `/admin/tiers`
- zero matches for `.tier` (field access) in backend/frontend source

- [ ] **Step 3: Start dev servers and smoke-test**

```bash
# Terminal 1
cd backend && npm run dev
# Terminal 2
cd frontend && npm run dev
```

In the browser:
1. Log in as admin
2. Click **"Valoraciones"** in the NavBar → should navigate to `/admin/ratings`
3. Verify the player list loads, each player has 3 sub-rating rows (Técnica / Físico / Posicionamiento) plus a Global row
4. Click a star in any sub-rating → it should update immediately, and the Global row should recompute (fractional stars + numeric like "3.67 / 5")
5. Open a game as admin, generate balanced teams → verify no crashes
6. Log out, log in as non-admin, open a game → verify no rating fields appear anywhere (check network tab on `GET /api/games/:id` and `GET /api/games/:id/teams`)

- [ ] **Step 4: Fix anything found in Steps 1-3**

If issues surface, fix inline and commit each fix separately with a descriptive message.

- [ ] **Step 5: Final commit if any straggler fixes were needed**

(Otherwise no commit here — Tasks 1-8 already committed their work.)

---

## Done criteria

- `users.tier` dropped; `technique`, `stamina`, `positioning` added with default `3`
- `/api/admin/ratings` GET and PUT endpoints live, admin-only, return `globalRating`
- `/api/games/:id/teams` and `/api/games/:id` strip all four rating fields for non-admin; admin gets all four
- Team balancer uses `globalRating`; `spreadWeakPlayers` is gone
- Admin UI at `/admin/ratings` shows three star pickers per player + fractional-star global + numeric
- NavBar says "Valoraciones" and links to `/admin/ratings` (desktop + mobile)
- `backend/npm test` passes
- Manual smoke test confirms optimistic update, global recompute, and leak prevention
