# Phase 4: Automation and Team Generation - Context

**Gathered:** 2026-03-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Admins can automate recurring game creation and generate fair teams -- randomly or balanced by hidden skill tiers -- removing manual coordination overhead on game day. Covers GAME-07, GAME-08, TEAM-01, TEAM-02, TEAM-03, TEAM-04.

</domain>

<decisions>
## Implementation Decisions

### Recurring schedule configuration
- Single recurring rule per team (one schedule: day, time, location, format)
- Admin configures: day of week, time, location, format (5v5/7v7/11v11) -- category always "training" for recurring
- Game auto-created the day before at 9:00 (e.g., Monday 9:00 for Tuesday training)
- Auto-created game triggers existing NOTF-01 new game email to all users
- Simple on/off toggle to activate/deactivate the schedule (no skip-specific-date)
- When deactivated, no games are auto-created; admin reactivates when ready (e.g., after holidays)

### Recurring schedule UI
- Admin-only panel/card at the top of the games page showing the active schedule
- Shows current schedule details + edit button + on/off toggle
- Only visible to admin users; regular players see no trace of the schedule config
- Edit opens a form: day selector, time picker, location text input, format dropdown

### Team generation trigger and display
- "Generar Equipos" button on game detail page (admin-only, visible when enough confirmed players)
- Dropdown with two options: "Aleatorio" (random) and "Equilibrado (por nivel)" (balanced by tier)
- Generated teams displayed as two columns (Equipo A / Equipo B) on the game detail page
- All players can see the generated teams; only admins see the generate/regenerate button
- Teams replace the single roster list view once generated
- Admin can hit "Regenerar" to get a new split -- previous teams are overwritten, no history
- Admin can manually swap players between teams after generation (tap a player to move them)

### Hidden tier system
- 3 tiers: 1 (lower), 2 (mid), 3 (higher)
- Default tier for all players: 2 (mid) -- admin adjusts as needed
- Dedicated admin-only page for tier management: list of all players with tier selectors (star rating style)
- Accessible from NavBar (admin-only link)
- Strictly hidden: tier data NEVER included in any API response to non-admin users
- Balanced team results show only "Equipo A" and "Equipo B" with no tier hints
- Admin API endpoints return tier data; player-facing endpoints strip it completely

### Balanced split algorithm
- Goal: equal mean tier rating between teams (not sum) -- handles odd player counts fairly
- Algorithm: shuffle players, then distribute to minimize mean tier difference between teams
- Randomized: same players produce different splits each generation (not deterministic)
- Odd player counts: uneven split allowed (e.g., 6v5) -- the larger team rotates players in practice
- For odd counts, optimize for equal mean rating so the larger team isn't unfairly stacked
- Random mode: pure random split, also handles odd numbers with uneven teams

### Claude's Discretion
- Exact scheduling mechanism (cron job, setTimeout, startup check, etc.)
- Team assignment data model (new table or columns on gamePlayers)
- Swap UI implementation details (drag-and-drop, tap-to-select, etc.)
- Loading states and error handling
- Admin tier management page layout details
- Algorithm implementation specifics (greedy, brute-force for small N, etc.)

</decisions>

<specifics>
## Specific Ideas

- The group rotates the extra player every 5 minutes when teams are uneven -- the app just needs to split, not manage rotation
- "Equilibrado por nivel" phrasing keeps it vague for players -- they don't know tiers exist, just that teams are "balanced"
- Schedule config should feel lightweight -- it's a one-time setup that runs in the background
- Star rating visual (filled/unfilled stars) for tier assignment is intuitive and quick

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- `backend/src/routes/games.ts`: Game creation logic with Zod validation -- recurring schedule reuses the same create flow
- `backend/src/routes/admin.ts`: Admin-only route pattern with `isAdmin` middleware -- extend for tier management
- `backend/src/middleware/auth.ts`: `isAuthenticated`, `isAdmin` middleware -- gate all new endpoints
- `backend/src/services/notifications.ts`: `notifyNewGame` function -- auto-created games trigger this
- `GameCard.svelte`: Game card component -- no changes needed, auto-created games render like any other
- `RosterList.svelte`: Player list rendering -- adapt for team display (two lists instead of one)
- `NavBar.svelte`: Navigation -- add admin-only link for tier management

### Established Patterns
- Drizzle ORM with SQLite, Zod validation for request bodies
- `isAdmin` middleware for admin-only operations
- Fire-and-forget async for notifications
- Svelte 5 `$state`/`$derived` runes for reactive UI state
- All UI text in Spanish
- Optimistic UI updates with revert on error (Phase 1 pattern)

### Integration Points
- `games` table: `captainHomeId`/`captainAwayId` columns already exist -- can store team captains
- `gamePlayers` table: needs team assignment column or new junction table for team splits
- `users` table: needs `tier` column (admin-only, filtered from non-admin responses)
- Game detail page (`frontend/src/routes/games/[id]/+page.svelte`): add team generation UI for admins
- Games page (`frontend/src/routes/games/+page.svelte`): add admin schedule panel at top
- New schema tables needed: recurring_schedules (day, time, location, format, active)

</code_context>

<deferred>
## Deferred Ideas

None -- discussion stayed within phase scope

</deferred>

---

*Phase: 04-automation-and-team-generation*
*Context gathered: 2026-03-22*
