# Phase 3: Post-Game Engagement - Context

**Gathered:** 2026-03-21
**Status:** Ready for planning

<domain>
## Phase Boundary

After a completed game, players can record goals scored and the game result, vote for MVP, and view cumulative stats with leaderboard rankings. This turns casual play into a persistent friendly competition. Creating/managing games and notifications are prior phases; team generation is Phase 4.

</domain>

<decisions>
## Implementation Decisions

### Stats entry flow
- Any attendee can set the game score (scoreHome/scoreAway) and result (W/D/L) — no admin gating
- Each player enters their own goals scored; admins can edit any player's goals
- Stats entry is always available for past games — no reporting window or deadline
- Score and goals are editable with change history logged (who changed what, when) for dispute transparency

### MVP voting
- Single vote per attendee — pick ONE best player (cannot vote for self per STAT-03)
- Votes are always visible — anyone can see who voted for whom (social/transparent)
- Vote is final — once submitted, cannot be changed
- Ties: all tied players share MVP for that game (inclusive)

### Rankings & leaderboards
- Accessed as a third tab on the games page: Upcoming / History / Rankings
- Single scrollable page with all ranking categories: Most Games Played, Top Scorer, Most MVPs
- Show all players (group is ~15-20 people, list stays manageable)
- Two ranking views: **Season** (resettable by admin) and **All-time**
- Season reset is an admin action that starts a new season period; all-time stats are never reset

### Post-game detail page
- Completed games get a separate view/layout from upcoming games — distinct post-game experience
- Game card in history shows: score + result badge + MVP name (summary)
- "Log your stats" badge on game cards that don't have the current player's stats yet (visual nudge)
- Tapping into detail reveals: full goal scorers list, MVP vote breakdown (who voted for whom), attendance
- Stats entry (goals + MVP vote) is inline on the post-game detail page — no separate form/modal
- Score entry is also inline on the post-game page

### Claude's Discretion
- Post-game page layout and visual design
- Score edit history implementation details
- Season management UI for admins
- How the game auto-transitions from upcoming to completed (time-based or manual)
- Loading states and error handling

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `GameCard.svelte`: Card component for game display — extend with score/MVP summary for history cards
- `ProgressBar.svelte`: Progress bar component — could adapt for voting progress
- `RosterList.svelte`: Player list rendering — reuse for goal scorers and attendance display
- `Toast.svelte` + `showToast`: Feedback notifications — use for stat submission confirmations
- `backend/src/services/sse.ts`: Real-time SSE with EventEmitter — use for live vote/stat updates

### Established Patterns
- Drizzle ORM with SQLite, Zod validation for request bodies
- Fire-and-forget async pattern for background operations
- Svelte 5 `$state`/`$derived` runes for reactive state
- `$lib/api/client.ts` for API calls with typed responses
- `$lib/utils/format.ts` for date/format utilities
- Tailwind CSS v4 with `@tailwindcss/vite` plugin

### Integration Points
- `games` table already has `scoreHome`, `scoreAway`, `result` columns — need new tables for player goals, MVP votes, seasons
- `gamePlayers` table links users to games — use for attendance validation (only attendees can enter stats/vote)
- Game detail page (`frontend/src/routes/games/[id]/+page.svelte`) already shows score/result badge — split into upcoming vs post-game views
- Games page (`frontend/src/routes/games/+page.svelte`) has Upcoming/History tabs — add Rankings tab
- NavBar component — no changes needed (Rankings lives inside games page)

</code_context>

<specifics>
## Specific Ideas

- "Most of our games are trainings, but the trainings are just matches between us. Treat them as if they were games with the scores, stats and everything. The idea is that this can be addictive for people so they come to play more." (from Phase 1)
- Game history card should show score + MVP at a glance — tap to see full breakdown
- Two ranking dimensions: Season (competitive, resettable) and All-time (permanent record)
- "Log your stats" nudge badge makes stats entry discoverable without being intrusive

</specifics>

<deferred>
## Deferred Ideas

- Time-windowed rankings beyond season/all-time (monthly, weekly) — v2 SOCL-01
- Email notification to remind players to log stats after a game — could be added to Phase 2 scope or v2
- Player profile pages with individual stat history — future phase

</deferred>

---

*Phase: 03-post-game-engagement*
*Context gathered: 2026-03-21*
