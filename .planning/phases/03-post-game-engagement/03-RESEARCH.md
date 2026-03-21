# Phase 3: Post-Game Engagement - Research

**Researched:** 2026-03-21
**Domain:** Post-game stats recording, MVP voting, cumulative rankings with Drizzle ORM + SQLite + Svelte 5
**Confidence:** HIGH

## Summary

Phase 3 adds post-game engagement features to the existing game management system. The core work is: (1) new database tables for player goals, MVP votes, seasons, and score change history, (2) new API endpoints for stats entry, voting, and leaderboard queries, (3) a redesigned post-game detail page with inline stats/vote entry, and (4) a Rankings tab on the games page.

The existing codebase is well-structured for this. The `games` table already has `scoreHome`, `scoreAway`, and `result` columns. The `gamePlayers` table provides attendance validation (only attendees can enter stats/vote). The SSE infrastructure can broadcast stat updates in real time. The frontend game detail page already branches on `isPast` and displays scores -- it needs extension, not rewrite.

**Primary recommendation:** Build backend schema + API first (new tables, migration, endpoints), then the post-game detail page (score entry, goals, MVP voting inline), then the Rankings tab with season/all-time views. Use Drizzle's aggregation queries for leaderboards -- no materialized views needed for ~20 players.

<user_constraints>

## User Constraints (from CONTEXT.md)

### Locked Decisions
- Any attendee can set the game score (scoreHome/scoreAway) and result (W/D/L) -- no admin gating
- Each player enters their own goals scored; admins can edit any player's goals
- Stats entry is always available for past games -- no reporting window or deadline
- Score and goals are editable with change history logged (who changed what, when) for dispute transparency
- Single vote per attendee -- pick ONE best player (cannot vote for self per STAT-03)
- Votes are always visible -- anyone can see who voted for whom (social/transparent)
- Vote is final -- once submitted, cannot be changed
- Ties: all tied players share MVP for that game (inclusive)
- Rankings accessed as a third tab on the games page: Upcoming / History / Rankings
- Single scrollable page with all ranking categories: Most Games Played, Top Scorer, Most MVPs
- Show all players (group is ~15-20 people, list stays manageable)
- Two ranking views: Season (resettable by admin) and All-time
- Season reset is an admin action that starts a new season period; all-time stats are never reset
- Completed games get a separate view/layout from upcoming games -- distinct post-game experience
- Game card in history shows: score + result badge + MVP name (summary)
- "Log your stats" badge on game cards that don't have the current player's stats yet (visual nudge)
- Tapping into detail reveals: full goal scorers list, MVP vote breakdown (who voted for whom), attendance
- Stats entry (goals + MVP vote) is inline on the post-game detail page -- no separate form/modal
- Score entry is also inline on the post-game page

### Claude's Discretion
- Post-game page layout and visual design
- Score edit history implementation details
- Season management UI for admins
- How the game auto-transitions from upcoming to completed (time-based or manual)
- Loading states and error handling

### Deferred Ideas (OUT OF SCOPE)
- Time-windowed rankings beyond season/all-time (monthly, weekly) -- v2 SOCL-01
- Email notification to remind players to log stats after a game -- could be added to Phase 2 scope or v2
- Player profile pages with individual stat history -- future phase

</user_constraints>

<phase_requirements>

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| STAT-01 | After a game, players can self-report their goals scored | New `playerGoals` table, POST/PUT endpoint, inline form on post-game page |
| STAT-02 | Game result (win/draw/loss) is recorded | Existing `scoreHome`/`scoreAway`/`result` columns on `games` table, PATCH endpoint for score entry, `scoreChangeHistory` table for audit |
| STAT-03 | All attendees can vote for best player (MVP) of the game (cannot vote for self) | New `mvpVotes` table with unique constraint on gameId+voterId, server-side self-vote rejection |
| STAT-04 | MVP votes are tallied and the winner is stored per game | Aggregation query with GROUP BY + COUNT on `mvpVotes`, tie handling returns all tied players |
| STAT-05 | Cumulative stats tracked per player: games played, goals scored, victories, MVP awards | Aggregation queries across `gamePlayers`, `playerGoals`, `games`, `mvpVotes` -- computed at query time |
| STAT-06 | Ranking leaderboards: most games played, top scorer, most MVPs | Rankings tab with three sections, season filtering via `seasons` table date ranges |

</phase_requirements>

## Standard Stack

### Core (Already in Project)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| drizzle-orm | ^0.45.1 | ORM for SQLite queries and schema | Already used throughout backend |
| drizzle-kit | (dev dep) | Schema migrations | Already used for DB migrations |
| zod | (existing) | Request validation schemas | Already used for all API validation |
| express | ^5.2.1 | API routing | Already mounted, add new router |
| svelte | 5.x | Frontend with $state/$derived runes | Already used for all UI |
| tailwindcss | v4 | Styling with @tailwindcss/vite | Already configured |

### Supporting (Already in Project)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| date-fns | ^4.1.0 | Date formatting for seasons, game dates | Season date range display |
| vitest | (dev dep) | Backend testing | New endpoint tests |
| supertest | (dev dep) | HTTP assertion testing | API endpoint tests |

### No New Dependencies Needed
This phase requires zero new npm packages. Everything builds on the existing stack. Drizzle handles aggregation queries, Zod validates new request bodies, SSE broadcasts stat updates.

## Architecture Patterns

### New Database Tables

```
schema.ts additions:
├── playerGoals       # Links player to game with goals count
├── mvpVotes          # Links voter to votee per game (immutable)
├── seasons           # Date-ranged season periods for rankings
└── scoreChangeHistory # Audit log for score/goal edits
```

### Schema Design

```typescript
// Player Goals -- one row per player per game
export const playerGoals = sqliteTable('player_goals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  goals: integer('goals').notNull().default(0),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => [
  uniqueIndex('player_goals_game_user_unique').on(table.gameId, table.userId),
]);

// MVP Votes -- one vote per voter per game, immutable
export const mvpVotes = sqliteTable('mvp_votes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  voterId: integer('voter_id').notNull().references(() => users.id),
  voteeId: integer('votee_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => [
  uniqueIndex('mvp_votes_game_voter_unique').on(table.gameId, table.voterId),
]);

// Seasons -- admin-created periods for ranking segmentation
export const seasons = sqliteTable('seasons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(), // e.g., "Season 1", "Spring 2026"
  startDate: text('start_date').notNull(), // ISO datetime
  endDate: text('end_date'), // null = current/active season
  createdBy: integer('created_by').notNull().references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

// Score Change History -- audit trail for dispute transparency
export const scoreChangeHistory = sqliteTable('score_change_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  changedBy: integer('changed_by').notNull().references(() => users.id),
  fieldChanged: text('field_changed').notNull(), // 'scoreHome', 'scoreAway', 'result', 'playerGoals'
  oldValue: text('old_value'),
  newValue: text('new_value').notNull(),
  targetUserId: integer('target_user_id').references(() => users.id), // for playerGoals changes
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});
```

### API Endpoints

```
New routes (stats router mounted at /api/games):

POST   /api/games/:id/score        -- Set/update game score (any attendee)
GET    /api/games/:id/score-history -- Get score change audit log
POST   /api/games/:id/goals        -- Set own goals (upsert)
PUT    /api/games/:id/goals/:userId -- Admin edit player goals
POST   /api/games/:id/mvp-vote     -- Cast MVP vote (one-time, cannot vote self)
GET    /api/games/:id/stats        -- Full game stats (goals, votes, MVP winner)
GET    /api/rankings               -- Leaderboard data (query param: season=all|{id})
GET    /api/seasons                -- List seasons
POST   /api/seasons                -- Create new season (admin)
```

### Recommended File Structure

```
backend/src/
├── routes/
│   ├── stats.ts              # Score entry, goals, MVP voting endpoints
│   └── rankings.ts           # Leaderboard + season endpoints
├── db/
│   └── schema.ts             # Add new tables to existing schema
└── __tests__/
    ├── stats.test.ts         # Stats endpoint tests
    └── rankings.test.ts      # Rankings endpoint tests

frontend/src/
├── routes/games/
│   ├── +page.svelte          # Add Rankings tab (third tab)
│   └── [id]/
│       └── +page.svelte      # Extend with post-game view
├── lib/
│   ├── components/
│   │   ├── PostGameDetail.svelte    # Post-game layout with inline stats
│   │   ├── ScoreEntry.svelte        # Inline score input
│   │   ├── GoalEntry.svelte         # Inline goal count input
│   │   ├── MvpVoting.svelte         # MVP vote picker
│   │   ├── MvpBreakdown.svelte      # Vote results display
│   │   ├── RankingsView.svelte      # Leaderboard display
│   │   └── SeasonSelector.svelte    # Season/All-time toggle
│   ├── api/
│   │   └── client.ts               # Add stats/rankings API methods
│   └── stores/
│       └── games.svelte.ts          # Extend activeTab to include 'rankings'
```

### Pattern: Inline Stats Entry on Post-Game Page

The game detail page (`[id]/+page.svelte`) already branches on `isPast`. The post-game view should be a distinct component (`PostGameDetail.svelte`) that renders inline forms for score, goals, and MVP voting. This follows the existing pattern where the page loads data and passes it to child components.

```typescript
// Post-game page flow:
// 1. Load game detail (existing endpoint, extended with stats)
// 2. If isPast -> render PostGameDetail instead of upcoming view
// 3. PostGameDetail contains:
//    - Score display/entry (ScoreEntry component)
//    - "Your stats" section with goal count input (GoalEntry)
//    - MVP voting section (MvpVoting or MvpBreakdown based on whether user voted)
//    - Full attendance list with goals per player
```

### Pattern: Rankings as Computed Queries

With ~15-20 players, leaderboards are computed at query time via SQL aggregation. No caching or materialized views needed.

```typescript
// Most Games Played: COUNT games where user is in gamePlayers with status='confirmed'
// Top Scorer: SUM(goals) from playerGoals
// Most MVPs: COUNT games where user has most votes (need subquery)
// Season filtering: WHERE game.date BETWEEN season.startDate AND season.endDate
```

### Pattern: Game Status Transition

For Claude's discretion on auto-transition: use a simple approach -- when any user loads a past-dated game that's still `status='upcoming'`, the API auto-transitions it to `status='completed'`. This avoids the need for cron jobs or scheduled tasks.

```typescript
// In GET /api/games/:id, after fetching game:
if (game.status === 'upcoming' && new Date(game.date) < new Date()) {
  await db.update(games).set({ status: 'completed' }).where(eq(games.id, gameId));
  game.status = 'completed';
}
```

### Anti-Patterns to Avoid
- **Separate stats form/modal:** Decision says inline -- do not create a separate route or modal for stats entry
- **Storing MVP winner as a column:** Compute from votes at query time, ties are handled naturally
- **Pre-computing rankings in a separate table:** Unnecessary for 15-20 players, adds sync complexity
- **Allowing vote changes:** Decision says vote is final -- do not add update/delete endpoints for votes

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SQL aggregation for rankings | Custom ranking calculation in JS | Drizzle's SQL aggregation (COUNT, SUM, GROUP BY) | Database handles ordering and ties correctly |
| Audit trail | Custom event sourcing | Simple `scoreChangeHistory` append-only table | Lightweight, queryable, matches project's SQLite approach |
| Unique constraint enforcement | Application-level duplicate checking | SQLite UNIQUE INDEX on (gameId, userId) / (gameId, voterId) | Race-condition-proof at DB level |
| Season date filtering | JS-level date filtering | SQL WHERE with date range | Efficient, correct with ISO 8601 text dates in SQLite |
| Self-vote prevention | Client-side only | Server-side validation + client-side UX | Client-side can be bypassed; server is the source of truth |

## Common Pitfalls

### Pitfall 1: Race Condition on MVP Vote
**What goes wrong:** Two users submit votes at the same time, unique constraint violation crashes instead of returning a friendly error.
**Why it happens:** SQLite throws UNIQUE constraint error on duplicate (gameId, voterId).
**How to avoid:** Catch the constraint error and return 409 Conflict with "You have already voted" message. Use INSERT ... ON CONFLICT DO NOTHING if you want to be extra safe.
**Warning signs:** Unhandled 500 errors in vote endpoint.

### Pitfall 2: Score Entry Without Game Status Check
**What goes wrong:** Users try to enter scores for upcoming or cancelled games.
**Why it happens:** No status validation on the score entry endpoint.
**How to avoid:** Validate that game.status is 'completed' (or date is past) before allowing score/stats entry. Auto-transition to 'completed' if date has passed.
**Warning signs:** Scores appearing on upcoming games.

### Pitfall 3: Attendee Validation Missing
**What goes wrong:** Non-attendees submit goals or votes for a game they didn't attend.
**Why it happens:** Forgetting to check `gamePlayers` table for the current user.
**How to avoid:** Every stats/vote endpoint must verify the user has a row in `gamePlayers` for that game with status 'confirmed'.
**Warning signs:** Stats from users not in the roster.

### Pitfall 4: Admin Goal Edit Without Audit Trail
**What goes wrong:** Admin changes a player's goals but there's no record of the change, leading to disputes.
**Why it happens:** Forgetting to insert into `scoreChangeHistory` when updating.
**How to avoid:** Wrap goal/score updates in a transaction that also inserts a change history row.
**Warning signs:** User complaints about changed stats with no evidence.

### Pitfall 5: Season Boundary Queries
**What goes wrong:** Games on the exact boundary date are included in both seasons or neither.
**Why it happens:** Using `>=` and `<=` with overlapping season boundaries.
**How to avoid:** Seasons use `startDate` (inclusive) and `endDate` (exclusive/null for active). When creating a new season, close the previous one by setting its `endDate` to the new season's `startDate`.
**Warning signs:** Duplicate counting in rankings across seasons.

### Pitfall 6: MVP Tally N+1 Problem
**What goes wrong:** Loading the game list with MVP names causes one query per game.
**Why it happens:** Fetching MVP winner separately for each game in history list.
**How to avoid:** For the history list, use a subquery or JOIN to fetch the MVP name alongside game data in a single query. For 15-20 games per page this is fine with a simple approach, but be aware as history grows.
**Warning signs:** Slow history page load.

## Code Examples

### Score Entry Endpoint (Backend)
```typescript
// Source: follows existing pattern from routes/games.ts and routes/roster.ts
const updateScoreSchema = z.object({
  scoreHome: z.number().int().min(0),
  scoreAway: z.number().int().min(0),
});

statsRouter.post('/:id/score', isAuthenticated, isVerified, validate(updateScoreSchema), async (req, res) => {
  const gameId = parseInt(req.params.id, 10);

  // Verify game exists and is completed/past
  const [game] = await db.select().from(games).where(eq(games.id, gameId));
  if (!game) return res.status(404).json({ message: 'Game not found' });

  // Verify user is an attendee
  const [attendance] = await db.select().from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, req.user!.id)));
  if (!attendance) return res.status(403).json({ message: 'Only attendees can enter scores' });

  const { scoreHome, scoreAway } = req.body;
  const result = scoreHome > scoreAway ? 'W' : scoreHome < scoreAway ? 'L' : 'D';

  // Log change history
  if (game.scoreHome !== null) {
    await db.insert(scoreChangeHistory).values({
      gameId, changedBy: req.user!.id,
      fieldChanged: 'score',
      oldValue: `${game.scoreHome}-${game.scoreAway}`,
      newValue: `${scoreHome}-${scoreAway}`,
    });
  }

  const [updated] = await db.update(games)
    .set({ scoreHome, scoreAway, result, status: 'completed' })
    .where(eq(games.id, gameId))
    .returning();

  res.json(updated);
});
```

### MVP Vote Endpoint (Backend)
```typescript
const mvpVoteSchema = z.object({
  voteeId: z.number().int().positive(),
});

statsRouter.post('/:id/mvp-vote', isAuthenticated, isVerified, validate(mvpVoteSchema), async (req, res) => {
  const gameId = parseInt(req.params.id, 10);
  const voterId = req.user!.id;
  const { voteeId } = req.body;

  // Cannot vote for self
  if (voterId === voteeId) {
    return res.status(400).json({ message: 'Cannot vote for yourself' });
  }

  // Verify both voter and votee are attendees
  const attendees = await db.select({ userId: gamePlayers.userId })
    .from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));
  const attendeeIds = attendees.map(a => a.userId);

  if (!attendeeIds.includes(voterId)) {
    return res.status(403).json({ message: 'Only attendees can vote' });
  }
  if (!attendeeIds.includes(voteeId)) {
    return res.status(400).json({ message: 'Can only vote for attendees' });
  }

  // Insert vote (unique constraint prevents double voting)
  try {
    const [vote] = await db.insert(mvpVotes)
      .values({ gameId, voterId, voteeId })
      .returning();
    res.status(201).json(vote);
  } catch (err: any) {
    if (err.message?.includes('UNIQUE constraint')) {
      return res.status(409).json({ message: 'You have already voted for this game' });
    }
    throw err;
  }
});
```

### Rankings Query (Backend)
```typescript
// Top scorer -- all-time
const topScorers = await db
  .select({
    userId: playerGoals.userId,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
    totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
  })
  .from(playerGoals)
  .innerJoin(users, eq(playerGoals.userId, users.id))
  .groupBy(playerGoals.userId)
  .orderBy(desc(sql`total_goals`));

// With season filter -- join through games to filter by date range
const topScorersInSeason = await db
  .select({
    userId: playerGoals.userId,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
    totalGoals: sql<number>`SUM(${playerGoals.goals})`.as('total_goals'),
  })
  .from(playerGoals)
  .innerJoin(users, eq(playerGoals.userId, users.id))
  .innerJoin(games, eq(playerGoals.gameId, games.id))
  .where(and(
    sql`${games.date} >= ${season.startDate}`,
    season.endDate ? sql`${games.date} < ${season.endDate}` : sql`1=1`
  ))
  .groupBy(playerGoals.userId)
  .orderBy(desc(sql`total_goals`));
```

### Svelte 5 Inline Stats Entry (Frontend Pattern)
```svelte
<!-- Source: follows existing pattern from [id]/+page.svelte -->
<script lang="ts">
  let { game, currentUserId } = $props();
  let myGoals = $state(0);
  let submitting = $state(false);
  let hasSubmitted = $derived(game.playerGoals?.some(g => g.userId === currentUserId));

  async function submitGoals() {
    submitting = true;
    try {
      await api.submitGoals(game.id, myGoals);
      showToast('Goals recorded!', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed', 'error');
    } finally {
      submitting = false;
    }
  }
</script>

{#if !hasSubmitted}
  <div class="flex items-center gap-3 py-3">
    <label class="text-sm font-medium text-gray-700">Your goals:</label>
    <input
      type="number"
      min="0"
      max="50"
      bind:value={myGoals}
      class="w-16 px-2 py-1 text-center border border-gray-300 rounded-lg"
    />
    <button
      onclick={submitGoals}
      disabled={submitting}
      class="px-3 py-1 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
    >
      {submitting ? 'Saving...' : 'Save'}
    </button>
  </div>
{:else}
  <p class="text-sm text-gray-600">You scored {myGoals} goals</p>
{/if}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Raw SQL for aggregations | Drizzle `sql` template tag with type casting | drizzle-orm 0.29+ | Type-safe aggregation queries |
| Svelte stores | Svelte 5 $state/$derived runes | Svelte 5 | Runes used throughout project, continue pattern |
| Separate form pages | Inline editing with optimistic UI | Project pattern from Phase 1 | Ball toggle uses this, apply to stats entry |

## Open Questions

1. **Game auto-transition timing**
   - What we know: Games need to move from 'upcoming' to 'completed' at some point
   - What's unclear: Whether to auto-transition on page load (lazy) or via a periodic check
   - Recommendation: Lazy transition on API access -- when any endpoint touches a game whose date has passed and status is 'upcoming', set it to 'completed'. Simple, no cron needed. The games list query can also do this in bulk for past-dated upcoming games.

2. **MVP winner storage vs computation**
   - What we know: MVP winner(s) need to be shown on game cards in history
   - What's unclear: Whether to store winner in `games` table or always compute from votes
   - Recommendation: Compute at query time. With ~15-20 players per game and 5-10 votes max, the aggregation is trivial. Avoid denormalization complexity. If the history list needs MVP names, use a subquery when fetching past games.

3. **W/D/L result semantics for training**
   - What we know: Trainings are treated as matches with scores
   - What's unclear: Whether W/D/L makes sense when there are no formal "sides"
   - Recommendation: Keep it simple -- the score is entered as Home vs Away, result is computed. For the group of friends, this is just fun tracking. The user explicitly said "treat them as if they were games."

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (existing) |
| Config file | `backend/vitest.config.ts` |
| Quick run command | `cd backend && npx vitest run --reporter=verbose` |
| Full suite command | `cd backend && npx vitest run` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| STAT-01 | Player self-reports goals | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "goals"` | No -- Wave 0 |
| STAT-02 | Game score/result recorded | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "score"` | No -- Wave 0 |
| STAT-03 | MVP voting, cannot vote self | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "mvp"` | No -- Wave 0 |
| STAT-04 | MVP tally + winner stored | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "tally"` | No -- Wave 0 |
| STAT-05 | Cumulative stats per player | unit | `cd backend && npx vitest run src/__tests__/rankings.test.ts -t "cumulative"` | No -- Wave 0 |
| STAT-06 | Ranking leaderboards | unit | `cd backend && npx vitest run src/__tests__/rankings.test.ts -t "leaderboard"` | No -- Wave 0 |

### Sampling Rate
- **Per task commit:** `cd backend && npx vitest run --reporter=verbose`
- **Per wave merge:** `cd backend && npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `backend/src/__tests__/stats.test.ts` -- covers STAT-01 through STAT-04
- [ ] `backend/src/__tests__/rankings.test.ts` -- covers STAT-05, STAT-06
- [ ] No new framework install needed -- vitest + supertest already configured

## Sources

### Primary (HIGH confidence)
- **Project codebase** -- schema.ts, routes/games.ts, routes/roster.ts, frontend pages, api/client.ts, vitest config
- **CONTEXT.md** -- all locked decisions, code context, integration points
- **STATE.md** -- project history, decisions, patterns

### Secondary (MEDIUM confidence)
- **Drizzle ORM aggregation patterns** -- based on existing project usage of `sql` template literals and `count()` (seen in games.ts lines 107-115)
- **SQLite unique constraint error handling** -- standard SQLite behavior for UNIQUE violations

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- no new dependencies, all patterns established in prior phases
- Architecture: HIGH -- schema design follows Drizzle/SQLite patterns used in project, API follows Express router pattern
- Pitfalls: HIGH -- race conditions, validation, audit trails are well-understood problems
- Frontend: HIGH -- extends existing page structure, uses established Svelte 5 rune patterns

**Research date:** 2026-03-21
**Valid until:** 2026-04-21 (stable -- no fast-moving dependencies)
