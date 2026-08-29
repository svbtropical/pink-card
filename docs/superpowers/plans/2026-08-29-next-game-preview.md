# Next Recurring Game Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Always show the next occurrence of every active recurring schedule in the `Próximos` tab — as a real joinable card once it exists, and as an inert greyed-out preview card before that.

**Architecture:** Extract the "when is the next training, and when does it open?" calculation out of `scheduler.ts` into a pure, testable module (`scheduleOccurrence.ts`). Two consumers share it: the scheduler (which uses `opensAt` as its creation gate, replacing the DST-drifting `UTC hour >= 9` check) and a new `GET /api/schedule/next` endpoint that feeds the frontend preview cards. The endpoint omits any occurrence whose game already exists, guaranteeing exactly one card per training at all times.

**Tech Stack:** Express 5 + Drizzle ORM (SQLite), TypeScript ESM (`NodeNext`, `"type": "module"` — **all relative imports need the `.js` extension**), vitest, SvelteKit + Svelte 5 runes (`$state`/`$derived`/`$props`), Tailwind v4, date-fns.

## Global Constraints

- **Timezone:** all wall-clock reasoning uses `APP_TIMEZONE` (`Europe/Madrid`) from `backend/src/utils/timezone.ts`. Never use `setUTCHours` to express a local time.
- **Opening time:** `OPEN_HOUR = 11` (11:00 Madrid), the day before the game. This is 09:00 UTC in summer (CEST, +2) and 10:00 UTC in winter (CET, +1).
- **Imports:** backend is ESM — relative imports MUST end in `.js` (e.g. `from '../utils/timezone.js'`), even for `.ts` source files.
- **UI copy is Spanish.** Existing components use unaccented text in some admin strings; user-facing copy in this feature uses correct accents (`Se abre mañana a las 11:00`).
- **Dark mode is required** on every new UI element — every Tailwind colour class needs a `dark:` counterpart. Follow `GameCard.svelte`.
- **No `Co-Authored-By` trailer** in any commit message.
- **Branch:** all work lands on `feat/next-game-preview`.

## File Structure

| File | Responsibility |
|---|---|
| `backend/src/services/scheduleOccurrence.ts` (create) | Pure calendar math: next occurrence + opening instant. No DB, no clock. |
| `backend/src/__tests__/scheduleOccurrence.test.ts` (create) | Unit tests for the above. |
| `backend/src/services/scheduledGames.ts` (create) | Sole owner of "does a game already exist for this occurrence?". Needs DB, so kept out of the pure module. |
| `backend/src/services/scheduler.ts` (modify) | Consumes the module; `opensAt` becomes the creation gate. |
| `backend/src/__tests__/scheduler.test.ts` (modify) | Fix the 3 pre-existing failures; retarget the gate test. |
| `backend/src/routes/schedule.ts` (modify) | Adds `GET /schedule/next`. |
| `frontend/src/lib/api/client.ts` (modify) | `NextScheduled` type + `api.getNextScheduled()`. |
| `frontend/src/lib/components/NextGamePreview.svelte` (create) | The inert preview card + relative "opens at" copy. |
| `frontend/src/routes/games/+page.svelte` (modify) | Renders previews; fixes the empty state. |

## Pre-existing test baseline (verified before work started)

`npx vitest run src/__tests__/scheduler.test.ts` on `main` → **3 failed / 4 passed**. Diagnosis, confirmed by running each in isolation:

- `does NOT create a game when schedule is inactive` — **fails in isolation too.** Genuine: the Proxy DB mock ignores `.where(eq(active, true))`, so it hands back the inactive schedule and the code proceeds.
- `does NOT create a game when today is not the day before` — **passes in isolation.**
- `does NOT create a game when hour < 9` — **passes in isolation.**

The last two are collateral damage: the `inactive` test throws at its `expect`, so the `vi.useRealTimers()` on its final line never executes and fake timers leak into the two tests after it. Fixing the first plus moving timer teardown into `afterEach` should fix all three. Task 2 does this.

`roster.test.ts` also has pre-existing failures. They are unrelated and out of scope — do not attempt to fix them.

---

### Task 1: `scheduleOccurrence` — pure calendar math

**Files:**
- Create: `backend/src/services/scheduleOccurrence.ts`
- Test: `backend/src/__tests__/scheduleOccurrence.test.ts`

**Interfaces:**
- Consumes: `zonedWallClockToUtc(year, monthIndex, day, hours, minutes, timeZone?)` and `APP_TIMEZONE` from `../utils/timezone.js` (both already exist).
- Produces:
  ```ts
  export const OPEN_HOUR = 11;
  export interface Occurrence { gameDate: Date; opensAt: Date; }
  export function nextOccurrence(
    schedule: { dayOfWeek: number; time: string },
    now: Date,
  ): Occurrence;
  ```
  Tasks 2 and 3 both import this.

- [ ] **Step 1: Write the failing test**

Create `backend/src/__tests__/scheduleOccurrence.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { nextOccurrence, OPEN_HOUR } from '../services/scheduleOccurrence.js';

// 2026-03-24 is a Tuesday; 2026-03-25 a Wednesday.
const WEDNESDAY = 3;

describe('nextOccurrence', () => {
  it('finds the next occurrence of the scheduled weekday', () => {
    // Monday 2026-03-23, 10:00 Madrid -> next Wednesday is 2026-03-25
    const { gameDate } = nextOccurrence(
      { dayOfWeek: WEDNESDAY, time: '18:00' },
      new Date('2026-03-23T09:00:00.000Z'),
    );
    // 18:00 Madrid in March (CET, +1) -> 17:00 UTC
    expect(gameDate.toISOString()).toBe('2026-03-25T17:00:00.000Z');
  });

  it('rolls to next week when today IS the scheduled weekday', () => {
    // Wednesday 2026-03-25 -> must NOT return today, but 2026-04-01
    const { gameDate } = nextOccurrence(
      { dayOfWeek: WEDNESDAY, time: '18:00' },
      new Date('2026-03-25T09:00:00.000Z'),
    );
    expect(gameDate.toISOString()).toBe('2026-04-01T16:00:00.000Z'); // April = CEST, +2
  });

  it('opens at 11:00 Madrid the day before, in winter (CET, +1 -> 10:00 UTC)', () => {
    const { opensAt } = nextOccurrence(
      { dayOfWeek: 2 /* Tuesday */, time: '20:45' },
      new Date('2026-01-12T09:00:00.000Z'), // Monday 12 Jan
    );
    expect(opensAt.toISOString()).toBe('2026-01-12T10:00:00.000Z');
  });

  it('opens at 11:00 Madrid the day before, in summer (CEST, +2 -> 09:00 UTC)', () => {
    const { opensAt } = nextOccurrence(
      { dayOfWeek: 2 /* Tuesday */, time: '20:45' },
      new Date('2026-07-27T05:00:00.000Z'), // Monday 27 Jul
    );
    expect(opensAt.toISOString()).toBe('2026-07-27T09:00:00.000Z');
  });

  it('opens exactly one calendar day before the game, across the DST boundary', () => {
    // Spain springs forward on Sunday 2026-03-29. Game Monday 2026-03-30,
    // so it opens Sunday 2026-03-29 at 11:00 Madrid, which is already CEST (+2).
    const { gameDate, opensAt } = nextOccurrence(
      { dayOfWeek: 1 /* Monday */, time: '20:00' },
      new Date('2026-03-27T09:00:00.000Z'), // Friday
    );
    expect(gameDate.toISOString()).toBe('2026-03-30T18:00:00.000Z');
    expect(opensAt.toISOString()).toBe('2026-03-29T09:00:00.000Z');
  });

  it('exposes the opening hour as a constant', () => {
    expect(OPEN_HOUR).toBe(11);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run from the `backend/` directory: `npx vitest run src/__tests__/scheduleOccurrence.test.ts`
Expected: FAIL — cannot resolve `../services/scheduleOccurrence.js`.

- [ ] **Step 3: Write the implementation**

Create `backend/src/services/scheduleOccurrence.ts`:

```ts
import { APP_TIMEZONE, zonedWallClockToUtc } from '../utils/timezone.js';

/** Hour (in APP_TIMEZONE) on the day before a game at which it opens for signups. */
export const OPEN_HOUR = 11;

export interface Occurrence {
  /** Kickoff instant. */
  gameDate: Date;
  /** Instant the game becomes joinable: OPEN_HOUR local, the day before. */
  opensAt: Date;
}

/**
 * The calendar date, in `timeZone`, that `instant` falls on.
 * Returned as plain numbers so the caller can do date arithmetic without
 * being dragged back into the host machine's timezone.
 */
function localCalendarDate(
  instant: Date,
  timeZone: string,
): { year: number; monthIndex: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(instant);

  const at: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') at[p.type] = p.value;

  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return {
    year: Number(at.year),
    monthIndex: Number(at.month) - 1,
    day: Number(at.day),
    weekday: WEEKDAYS.indexOf(at.weekday as string),
  };
}

/**
 * The next occurrence of `schedule.dayOfWeek` strictly after today, where
 * "today" is evaluated in APP_TIMEZONE. If today IS that weekday, rolls to
 * next week (matching the previous scheduler behaviour).
 */
export function nextOccurrence(
  schedule: { dayOfWeek: number; time: string },
  now: Date,
): Occurrence {
  const today = localCalendarDate(now, APP_TIMEZONE);

  let daysUntil = schedule.dayOfWeek - today.weekday;
  if (daysUntil <= 0) daysUntil += 7;

  // Do the day arithmetic in a UTC calendar to sidestep host-timezone drift,
  // then hand the resulting Y/M/D back as a wall-clock date.
  const gameCalendar = new Date(Date.UTC(today.year, today.monthIndex, today.day));
  gameCalendar.setUTCDate(gameCalendar.getUTCDate() + daysUntil);

  const openCalendar = new Date(gameCalendar);
  openCalendar.setUTCDate(openCalendar.getUTCDate() - 1);

  const [hours, minutes] = schedule.time.split(':').map(Number);

  const gameDate = zonedWallClockToUtc(
    gameCalendar.getUTCFullYear(),
    gameCalendar.getUTCMonth(),
    gameCalendar.getUTCDate(),
    hours as number,
    minutes as number,
  );

  const opensAt = zonedWallClockToUtc(
    openCalendar.getUTCFullYear(),
    openCalendar.getUTCMonth(),
    openCalendar.getUTCDate(),
    OPEN_HOUR,
    0,
  );

  return { gameDate, opensAt };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/scheduleOccurrence.test.ts`
Expected: PASS, 6/6.

If a date assertion is off by an hour, do NOT adjust the expected value to match the code — re-check the DST direction against `src/__tests__/timezone.test.ts`, which is already green and encodes the correct offsets.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/scheduleOccurrence.ts backend/src/__tests__/scheduleOccurrence.test.ts
git commit -m "feat(scheduler): extract pure next-occurrence calculation"
```

---

### Task 2: Scheduler uses `opensAt` as its gate

**Files:**
- Modify: `backend/src/services/scheduler.ts`
- Modify: `backend/src/__tests__/scheduler.test.ts`

**Interfaces:**
- Consumes: `nextOccurrence`, `OPEN_HOUR` from `./scheduleOccurrence.js` (Task 1).
- Produces: no new exports. `checkAndCreateGames()` keeps its signature.

- [ ] **Step 1: Fix the leaking test teardown**

In `backend/src/__tests__/scheduler.test.ts`, change the `afterEach` block so timers are always restored even when an assertion throws:

```ts
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
```

Then delete the now-redundant trailing `vi.useRealTimers();` line from the body of **every** test in the file (there are 7).

- [ ] **Step 2: Delete the `inactive` test**

This test cannot work as written: the Proxy DB mock does not interpret `.where(eq(recurringSchedules.active, true))`, so it returns the inactive schedule regardless and the code proceeds to create a game.

Repairing it (by feeding it the empty result set SQL would really produce) would make it identical to the existing `does NOT create a game when no schedule exists` test — two names for one assertion, implying coverage that does not exist. **Delete the `does NOT create a game when schedule is inactive` test entirely.**

Add this comment directly above the surviving `does NOT create a game when no schedule exists` test so the gap is recorded rather than forgotten:

```ts
  // NOTE: the `active` filter is applied in SQL (`where(eq(schedules.active, true))`).
  // The Proxy db mock cannot evaluate a where-clause, so that filter is not covered
  // by a unit test here — its correctness rests on the query in checkAndCreateGames.
```

Do not build a filter-aware mock for it.

- [ ] **Step 3: Run the tests to confirm the baseline is now green**

Run: `npx vitest run src/__tests__/scheduler.test.ts`
Expected: **6 passed** (7 original minus the deleted `inactive` test), before any production code changes. If anything still fails, stop and report — the production change must start from a green file.

- [ ] **Step 4: Commit the test repair separately**

```bash
git add backend/src/__tests__/scheduler.test.ts
git commit -m "test(scheduler): fix leaking fake timers and unobservable active-filter assertion"
```

- [ ] **Step 5: Retarget the gate test to `opensAt`**

The test named `does NOT create a game when hour < 9` describes the old rule. Replace it, and its `hour >= 9` sibling, with tests of the new 11:00-Madrid gate. Replace the test currently named `creates a game when schedule is active and today is the day before the scheduled day and hour >= 9` with:

```ts
  it('creates a game once the 11:00 Madrid opening time has passed', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-03-24, 11:30 Madrid (CET, +1) = 10:30 UTC -> past the 10:00 UTC gate
    vi.useFakeTimers({ now: new Date('2026-03-24T10:30:00.000Z') });

    dbResponses = [
      [schedule],   // 1: select active schedules
      [],           // 2: idempotency check - no existing game
      [{ id: 42 }], // 3: insert returning
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42 }),
      1,
    );
  });
```

and replace the `hour < 9` test with:

```ts
  it('does NOT create a game before the 11:00 Madrid opening time', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3,
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-03-24, 09:30 Madrid = 08:30 UTC -> before the 10:00 UTC gate
    vi.useFakeTimers({ now: new Date('2026-03-24T08:30:00.000Z') });

    dbResponses = [
      [schedule], // 1: select active schedules
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();
  });
```

Both of these still pass against the *old* code (at 08:30 UTC and 10:30 UTC the old `hour >= 9` rule and the new 10:00-UTC rule happen to agree). They are regression guards, not the discriminating test — Step 6 adds that.

- [ ] **Step 6: Add the test that actually discriminates old gate from new**

Old rule and new rule only disagree in **winter**, between 09:00 and 10:00 UTC. Append to `scheduler.test.ts`:

```ts
  it('does not open at 09:30 UTC in winter (that is only 10:30 Madrid)', async () => {
    const schedule = {
      id: 1,
      dayOfWeek: 3, // Wednesday
      time: '18:00',
      location: 'Campo Principal',
      format: '7v7',
      active: true,
      createdBy: 1,
    };

    // Tuesday 2026-01-13, 09:30 UTC = 10:30 Madrid (CET, +1). The OLD rule
    // (hour >= 9) would have created the game here; the new one must not.
    vi.useFakeTimers({ now: new Date('2026-01-13T09:30:00.000Z') });

    dbResponses = [
      [schedule],
    ];

    await checkAndCreateGames();

    expect(mockNotifyNewGame).not.toHaveBeenCalled();
  });
```

Note `2026-01-13` is a Tuesday, so `dayOfWeek: 3` (Wednesday) makes it the day before.

- [ ] **Step 7: Run tests to verify exactly this one fails**

Run: `npx vitest run src/__tests__/scheduler.test.ts`
Expected: **1 failed** — `does not open at 09:30 UTC in winter`, with `notifyNewGame` having been called once. Every other test passes. If anything else fails, stop and report before touching production code.

- [ ] **Step 8: Rewrite the scheduler to use the shared module**

In `backend/src/services/scheduler.ts`:

1. Delete the entire `getNextDayOfWeek` function (lines 22-35).
2. Add to the imports: `import { nextOccurrence } from './scheduleOccurrence.js';`
3. In `checkAndCreateGames`, delete these three lines:

```ts
    const currentHourUTC = now.getUTCHours();

    // 2. Only proceed if hour >= 9 (UTC)
    if (currentHourUTC < 9) return;
```

   and delete the `todayUTC` constant plus the `todayUTC` argument from the `processSchedule(schedule, now, todayUTC)` call, so it becomes `processSchedule(schedule, now)`.

4. Replace the top of `processSchedule` (its signature and steps 1-3) with:

```ts
async function processSchedule(
  schedule: typeof recurringSchedules.$inferSelect,
  now: Date,
): Promise<void> {
  // 1. When is the next occurrence, and when does it open for signups?
  const { gameDate, opensAt } = nextOccurrence(schedule, now);

  // 2. Not open yet -> nothing to do.
  if (now.getTime() < opensAt.getTime()) return;

  const targetDateISO = gameDate.toISOString();

  // 3. The UTC calendar day the game falls on, for the idempotency range check.
  const gameDayUTC = new Date(Date.UTC(
    gameDate.getUTCFullYear(),
    gameDate.getUTCMonth(),
    gameDate.getUTCDate(),
  ));
```

   Leave steps 4-6 (the idempotency query, the insert, and the notification) exactly as they are for now — they already reference `gameDayUTC` and `targetDateISO`. Step 9 extracts the idempotency query.

- [ ] **Step 9: Extract the existence check into its own module**

Task 3's endpoint must ask the exact same question ("does a game already exist for this occurrence?"). Two copies would let a preview and a real card both render — the one bug this feature must not have. Give the question a single owner.

Create `backend/src/services/scheduledGames.ts`:

```ts
import { db } from '../db/index.js';
import { games } from '../db/schema.js';
import { and, eq } from 'drizzle-orm';

/**
 * Has the game for this occurrence already been created?
 *
 * Sole owner of this question — both the scheduler (to stay idempotent) and
 * the /schedule/next endpoint (to avoid showing a preview beside the real
 * card) call this. If the two ever disagreed, a training would appear twice.
 *
 * Date comparison is done in JS: game dates are stored as ISO text in SQLite,
 * so a range query would be a string comparison anyway.
 */
export async function gameExistsForOccurrence(
  schedule: { location: string; format: string },
  gameDate: Date,
): Promise<boolean> {
  const dayStart = new Date(Date.UTC(
    gameDate.getUTCFullYear(),
    gameDate.getUTCMonth(),
    gameDate.getUTCDate(),
  ));
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  const candidates = await db
    .select()
    .from(games)
    .where(
      and(
        eq(games.location, schedule.location),
        eq(games.format, schedule.format),
        eq(games.category, 'training'),
      )
    );

  const startISO = dayStart.toISOString();
  const endISO = dayEnd.toISOString();

  return candidates.some((g: any) => g.date >= startISO && g.date < endISO);
}
```

Then in `scheduler.ts`, replace the whole of step 4 (the `startOfGameDay`/`endOfGameDay` constants, the `existingGames` query, the `alreadyExists` filter, and the `if (alreadyExists) return;`) with:

```ts
  // 4. Idempotency: bail if this occurrence's game already exists.
  if (await gameExistsForOccurrence(schedule, gameDate)) return;
```

Add the import: `import { gameExistsForOccurrence } from './scheduledGames.js';`

The `gameDayUTC` constant added in Step 8 is now unused in `processSchedule` — delete it too. Drop any now-unused imports (`games` may still be needed for the insert; check before removing).

- [ ] **Step 10: Run the full scheduler suite**

Run: `npx vitest run src/__tests__/scheduler.test.ts src/__tests__/scheduleOccurrence.test.ts src/__tests__/timezone.test.ts`
Expected: **all pass**.

The scheduler tests mock `../db/index.js`, and `scheduledGames.ts` imports `db` from that same mocked module, so the existing mock covers it — the `dbResponses` sequencing in each test is unchanged (still: schedules query, then the existence query, then the insert).

- [ ] **Step 11: Verify the backend still compiles**

Run: `npm run build`
Expected: exit 0. (`tsconfig.json` excludes `src/__tests__`, so this checks production code only.)

- [ ] **Step 12: Commit**

```bash
git add backend/src/services/scheduler.ts backend/src/services/scheduledGames.ts backend/src/__tests__/scheduler.test.ts
git commit -m "fix(scheduler): open recurring games at 11:00 Madrid year-round"
```

---

### Task 3: `GET /api/schedule/next`

**Files:**
- Modify: `backend/src/routes/schedule.ts`

**Interfaces:**
- Consumes: `nextOccurrence` from `../services/scheduleOccurrence.js` (Task 1) and `gameExistsForOccurrence(schedule, gameDate): Promise<boolean>` from `../services/scheduledGames.js` (Task 2, Step 9).
- Produces: `GET /api/schedule/next` returning `NextScheduled[]`:
  ```ts
  {
    scheduleId: number;
    gameDate: string;   // ISO
    opensAt: string;    // ISO
    location: string;
    format: '5v5' | '7v7' | '11v11';
    category: 'training';
  }
  ```
  Task 4 mirrors this shape in the frontend client.

- [ ] **Step 1: Add the route**

In `backend/src/routes/schedule.ts`, add these imports (the existing `recurringSchedules` and `eq` imports already exist — leave them):

```ts
import { nextOccurrence } from '../services/scheduleOccurrence.js';
import { gameExistsForOccurrence } from '../services/scheduledGames.js';
```

Then insert this route **immediately after** the existing `GET /` handler and **before** `POST /`. Route order matters: `/next` must be registered before any `/:id` route so it is not swallowed as an id.

```ts
// GET /api/schedule/next - Next occurrence of each active schedule that does
// not yet have a game. Used by the "próximo entrenamiento" preview card.
scheduleRouter.get('/next', async (_req: Request, res: Response) => {
  try {
    const active = await db
      .select()
      .from(recurringSchedules)
      .where(eq(recurringSchedules.active, true));

    const now = new Date();
    const previews = [];

    for (const schedule of active) {
      const { gameDate, opensAt } = nextOccurrence(schedule, now);

      // If the game already exists, the real card is showing — never duplicate it.
      // Same helper the scheduler uses for idempotency, so the two cannot disagree.
      if (await gameExistsForOccurrence(schedule, gameDate)) continue;

      previews.push({
        scheduleId: schedule.id,
        gameDate: gameDate.toISOString(),
        opensAt: opensAt.toISOString(),
        location: schedule.location,
        format: schedule.format,
        category: 'training' as const,
      });
    }

    previews.sort((a, b) => a.gameDate.localeCompare(b.gameDate));
    res.json(previews);
  } catch (error) {
    console.error('Error getting next scheduled games:', error);
    res.status(500).json({ message: 'Failed to get next scheduled games' });
  }
});
```

- [ ] **Step 2: Verify it compiles**

Run: `npm run build`
Expected: exit 0.

- [ ] **Step 3: Verify the route by hand**

Start the backend (`npm run dev`), then with a logged-in session cookie:

```bash
curl -s -b cookies.txt http://localhost:3000/api/schedule/next
```

Expected: a JSON array. With one active Tuesday 20:45 schedule and no game created yet, exactly one object whose `gameDate` is the next Tuesday and whose `opensAt` is the Monday before at 11:00 Madrid. If it returns `[]`, check that a schedule exists and is `active`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/schedule.ts
git commit -m "feat(schedule): add GET /api/schedule/next for upcoming previews"
```

---

### Task 4: Frontend API client + preview component

**Files:**
- Modify: `frontend/src/lib/api/client.ts`
- Create: `frontend/src/lib/components/NextGamePreview.svelte`

**Interfaces:**
- Consumes: the endpoint from Task 3.
- Produces: `api.getNextScheduled(): Promise<NextScheduled[]>`, the exported `NextScheduled` interface, and a `NextGamePreview` component taking `{ preview }: { preview: NextScheduled }`. Task 5 uses both.

- [ ] **Step 1: Add the type and client method**

In `frontend/src/lib/api/client.ts`, add next to the existing `Schedule` interface (around line 140):

```ts
export interface NextScheduled {
  scheduleId: number;
  gameDate: string;
  opensAt: string;
  location: string;
  format: '5v5' | '7v7' | '11v11';
  category: 'training';
}
```

and next to `getSchedules` (around line 414):

```ts
  getNextScheduled: () =>
    apiFetch<NextScheduled[]>('/schedule/next'),
```

- [ ] **Step 2: Create the preview component**

Create `frontend/src/lib/components/NextGamePreview.svelte`:

```svelte
<script lang="ts">
  import type { NextScheduled } from '$lib/api/client';
  import { formatGameDate, formatFormat } from '$lib/utils/format';
  import { format, isSameDay, addDays, parseISO } from 'date-fns';
  import { es } from 'date-fns/locale';

  let { preview }: { preview: NextScheduled } = $props();

  // "Se abre ..." copy, relative to today. Never promises a time in the past:
  // if the opening moment has passed but no game exists yet (e.g. the server
  // restarted and the hourly scheduler has not ticked), say "en breve".
  const opensLabel = $derived.by(() => {
    const opens = parseISO(preview.opensAt);
    const now = new Date();

    if (opens.getTime() <= now.getTime()) return 'Se abre en breve';

    const hhmm = format(opens, 'HH:mm');

    if (isSameDay(opens, now)) return `Se abre hoy a las ${hhmm}`;
    if (isSameDay(opens, addDays(now, 1))) return `Se abre mañana a las ${hhmm}`;

    const weekday = format(opens, 'EEEE', { locale: es });
    return `Se abre el ${weekday} a las ${hhmm}`;
  });
</script>

<div
  class="block bg-white/60 dark:bg-gray-800/40 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 p-4"
>
  <!-- Header: Date + badges -->
  <div class="flex items-start justify-between mb-3">
    <div>
      <p class="text-sm font-semibold text-gray-500 dark:text-gray-400">
        {formatGameDate(preview.gameDate)}
      </p>
      <p class="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{preview.location}</p>
    </div>
    <div class="flex gap-1.5 flex-shrink-0">
      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-600">
        {formatFormat(preview.format)}
      </span>
      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
        Entrenamiento
      </span>
    </div>
  </div>

  <!-- Opening time -->
  <div class="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 italic">
    <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span>{opensLabel}</span>
  </div>
</div>
```

Note: this is a `<div>`, not an `<a>`. It has no `href`, no hover classes and no `cursor-pointer` — that inertness is the feature, so do not "improve" it by making it clickable.

- [ ] **Step 3: Verify types and Svelte compile**

Run from the `frontend/` directory: `npm run check`
Expected: 0 errors. (3 pre-existing warnings are expected and fine.)

If `formatGameDate` or `formatFormat` are not exported from `$lib/utils/format`, check the actual export names in that file — `GameCard.svelte` imports both, so they exist.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/api/client.ts frontend/src/lib/components/NextGamePreview.svelte
git commit -m "feat(ui): add inert next-training preview card"
```

---

### Task 5: Render previews in the Próximos tab

**Files:**
- Modify: `frontend/src/routes/games/+page.svelte`

**Interfaces:**
- Consumes: `api.getNextScheduled()` and `NextGamePreview` (Task 4).
- Produces: nothing further.

- [ ] **Step 1: Load the previews**

In the `<script>` block of `frontend/src/routes/games/+page.svelte`, add to the imports:

```ts
  import NextGamePreview from '$lib/components/NextGamePreview.svelte';
  import { api, type NextScheduled } from '$lib/api/client';
```

and add below the existing `$effect`:

```ts
  let previews = $state<NextScheduled[]>([]);

  // Preview loading is best-effort: a failure here must never take down the
  // real games list, so swallow the error and render nothing.
  $effect(() => {
    if (gamesStore.activeTab !== 'upcoming') return;
    api.getNextScheduled()
      .then((rows) => { previews = rows; })
      .catch(() => { previews = []; });
  });
```

- [ ] **Step 2: Fix the empty state**

The empty-state branch currently reads `{:else if gamesStore.games.length === 0}` and would print "No hay partidos próximos" above a preview card. Change that line to:

```svelte
    {:else if gamesStore.games.length === 0 && !(gamesStore.activeTab === 'upcoming' && previews.length > 0)}
```

- [ ] **Step 3: Render the previews**

Replace the `upcoming` branch (currently the `{:else if gamesStore.activeTab === 'upcoming'}` block containing the `{#each}` over `gamesStore.games`) with:

```svelte
    {:else if gamesStore.activeTab === 'upcoming'}
      <!-- Upcoming: real game cards, then previews of not-yet-open trainings -->
      <div class="flex flex-col gap-3">
        {#each gamesStore.games as game (game.id)}
          <GameCard {game} />
        {/each}
        {#each previews as preview (preview.scheduleId)}
          <NextGamePreview {preview} />
        {/each}
      </div>
```

- [ ] **Step 4: Verify types and Svelte compile**

Run: `npm run check`
Expected: 0 errors.

- [ ] **Step 5: Manual verification**

With the backend running and at least one **active** recurring schedule whose game has not been created yet, open the app and go to `Próximos`. Confirm all of:

1. A greyed, dashed-border card appears below any real games, showing the next occurrence's date, location, `5v5` and `Entrenamiento` badges.
2. The bottom line reads `Se abre el <weekday> a las 11:00` (or `hoy`/`mañana` when close).
3. **The card is not clickable** — no pointer cursor, no navigation on click.
4. Toggle the schedule off in the admin panel and reload: the preview disappears.
5. Switch to dark mode: text and borders remain legible.
6. With zero real games and one preview, the text "No hay partidos próximos" must **not** appear.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/routes/games/+page.svelte
git commit -m "feat(ui): show next recurring training in Próximos"
```

---

### Task 6: Full verification and merge

**Files:** none modified.

- [ ] **Step 1: Run the whole backend suite**

Run from `backend/`: `npx vitest run`
Expected: the `scheduler.test.ts` and `scheduleOccurrence.test.ts` files fully pass. `roster.test.ts` will still show its pre-existing failures — compare the failure list against the baseline captured at the top of this plan and confirm **no new failure has appeared**. If a new one has, fix it before merging.

- [ ] **Step 2: Build both halves**

```bash
cd backend && npm run build
cd ../frontend && npm run build
```

Expected: both exit 0.

- [ ] **Step 3: Merge to main**

```bash
git checkout main
git merge --no-ff feat/next-game-preview -m "feat: show next recurring training in Próximos"
git push origin main
```

- [ ] **Step 4: Deploy**

From the laptop: `bash deploy.sh pi@100.96.23.51`

Then confirm on `https://pinkcard.servegame.com` that the preview card renders for the team's real Tuesday schedule.
