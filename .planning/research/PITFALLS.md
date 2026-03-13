# Pitfalls Research

**Domain:** Futsal team management / sports coordination platform
**Researched:** 2026-03-13
**Confidence:** HIGH (well-established software patterns: concurrency, OAuth, notifications, data integrity)

## Critical Pitfalls

### Pitfall 1: Roster Race Condition -- Double-Booking the Last Spot

**What goes wrong:**
Two players click "Join" at the same moment when only one spot remains. Both requests read the current count as 11/12, both insert, roster ends up at 13/12. The waiting list is bypassed. This extends to waiting list promotion: when a player leaves, multiple waiting-list members could be promoted simultaneously.

**Why it happens:**
Developers use a check-then-insert pattern (`SELECT count, then INSERT if count < max`) without database-level locking. Under concurrent requests, both transactions see the stale count before either commits.

**How to avoid:**
Use a PostgreSQL advisory lock or a serializable transaction on the game roster. The recommended approach: use a single atomic SQL statement that inserts only if the count is below the cap.

```sql
INSERT INTO game_roster (game_id, player_id, status)
SELECT :game_id, :player_id,
  CASE WHEN (SELECT COUNT(*) FROM game_roster WHERE game_id = :game_id AND status = 'confirmed') < :max_players
    THEN 'confirmed' ELSE 'waiting' END
WHERE NOT EXISTS (SELECT 1 FROM game_roster WHERE game_id = :game_id AND player_id = :player_id);
```

Alternatively, use `SELECT ... FOR UPDATE` on the game row before checking/inserting. Add a database constraint: a partial unique index or a CHECK constraint to enforce the cap at the DB level, not just application level.

**Warning signs:**
- Roster count exceeds max_players in any test or manual check
- No database-level constraint enforcing the cap
- Join logic uses two separate queries (SELECT then INSERT) outside a single transaction

**Phase to address:**
Phase 1 (Core game calls and roster). This must be correct from day one -- it is the most-used feature.

---

### Pitfall 2: Waiting List Promotion Cascade Gone Wrong

**What goes wrong:**
Player A leaves a full game. The system promotes the first waiting-list player (B). But B gets notified and never confirms/rejects. Meanwhile player C on the waiting list is stuck indefinitely. Or worse: the leave + promote logic fires twice due to a retry, promoting two players at once.

**Why it happens:**
The promotion logic is treated as a simple "move next person up" but does not account for: (1) the promotion being idempotent, (2) timing out unresponsive promoted players, (3) concurrent leave events.

**How to avoid:**
- Make the promotion trigger synchronous within the same transaction as the leave. When a player leaves, in one transaction: remove them, promote the next waiting player to confirmed status.
- Auto-promotion should be immediate (no confirmation required). In a casual friend group, people on the waiting list already want to play -- making them re-confirm adds friction and complexity.
- Ensure the leave + promote operation is idempotent: if the player is already removed, do nothing.
- Use `ORDER BY joined_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED` to pick the next waiting player atomically.

**Warning signs:**
- Promotion logic is in a separate async process or event handler rather than the same transaction
- No ordering guarantee on the waiting list
- No handling for "what if there is nobody on the waiting list"

**Phase to address:**
Phase 1 (Roster management). Waiting list promotion is part of the core join/leave flow.

---

### Pitfall 3: Self-Reported Stats Without Integrity Guardrails

**What goes wrong:**
Players report their own goals after a game. Without guardrails: a player claims 8 goals in a 3-2 game. Or goals are reported for a game that has not happened yet. Or stats are edited months later. Rankings become meaningless because the data is unreliable.

**Why it happens:**
Developers trust the UI to prevent bad data ("we will just validate in the frontend"). But there is no server-side validation tying individual goal claims to the game result. The data model lacks the constraints needed to maintain integrity.

**How to avoid:**
- Record the total game result (e.g., 5-3) first, then allow individual goal claims. Validate that total claimed goals per team do not exceed the team's score.
- Lock stat entry to a time window (e.g., 48 hours after game time). After that, only admins can edit.
- Stats should only be submittable for games with status "completed" (not upcoming or in-progress).
- Add a `finalized` flag on game stats. Once an admin finalizes, no further edits by players.

**Warning signs:**
- No game result is recorded before individual stats
- No server-side validation on goal totals
- No time-based lockout on stat editing
- Stats can be submitted for future games

**Phase to address:**
Phase 2 (Post-game stats). Design the data model and validation rules before building the UI.

---

### Pitfall 4: MVP Vote Manipulation and Edge Cases

**What goes wrong:**
MVP voting seems simple but has edge cases: a player votes for themselves, a player who did not attend votes, votes are cast before the game happens, or a tie is not handled. In a friend group, perceived unfairness in MVP tracking will cause complaints faster than any bug.

**Why it happens:**
Voting is treated as a trivial feature (just a dropdown and a count), but the constraints around who/when/what are the actual complexity.

**How to avoid:**
- Enforce: only players who attended the game can vote. Check against the roster's confirmed+attended list.
- Decide upfront: can players vote for themselves? Recommendation: no, it removes gaming incentive and feels more fair.
- Enforce: voting opens only after the game is marked complete, and closes within a time window.
- Handle ties: use a clear tiebreaker rule (e.g., both players get the MVP, or the player with fewer total MVPs wins). Document the rule visibly.
- One vote per player per game, enforced by a unique constraint `(game_id, voter_id)`.

**Warning signs:**
- No attendance check in the voting endpoint
- No unique constraint preventing double votes
- Tie handling is not defined in the data model or business logic

**Phase to address:**
Phase 2 (MVP voting). Define rules before implementation; document tiebreakers in the UI.

---

### Pitfall 5: Hidden Tier Leakage in Balanced Team Generator

**What goes wrong:**
Admin-only skill tiers are exposed through the team generator output. If the algorithm consistently puts the same "strong" players together or always distributes them evenly in a predictable pattern, players reverse-engineer who is in which tier. Or worse: the tiers leak through API responses, browser dev tools, or frontend state.

**Why it happens:**
The algorithm is correct but the output is too transparent. Or the API returns tier data that the frontend "hides" with CSS/conditional rendering, but it is visible in the network tab.

**How to avoid:**
- Never send tier data to the frontend. The API endpoint for team generation should accept a game_id and return only the two team lists (player names/IDs). Tiers stay server-side only.
- Add randomness to the balanced generator: shuffle within tiers so the output is not deterministic. Players should not be able to predict teams.
- The team generation endpoint should be admin-only. Non-admins see only the result.
- Consider: do not label generated teams as "Team A" and "Team B" with the same ordering every time. Shuffle the team assignment.

**Warning signs:**
- Tier field exists in the player API response (even if the frontend does not display it)
- Team generator produces identical teams for the same set of players repeatedly
- Frontend fetches player data that includes tier information

**Phase to address:**
Phase 3 (Team generators). Security review of API responses before shipping.

---

### Pitfall 6: Notification Spam and Threshold Flapping

**What goes wrong:**
The system sends an email when the player count reaches the minimum (e.g., 10 for 5v5). Then someone leaves (count drops to 9), triggering a "below minimum" email. Then the waiting list promotes someone (back to 10), triggering another "minimum reached" email. Players get 3 emails in 5 minutes. Over a week of this, players mute or unsubscribe.

**Why it happens:**
Notifications are triggered by state transitions without debouncing or considering the frequency of changes around the threshold.

**How to avoid:**
- Debounce threshold notifications: after sending a "minimum reached" email, do not send a "below minimum" email for at least 30 minutes.
- Only send the "minimum reached" notification once per game call (use a `notified_at` timestamp on the game record).
- For the "below minimum" notification, only send it if the game is within 24 hours -- earlier drops will likely self-correct.
- Keep a notification log per game to prevent duplicate sends.
- Consider: batch notifications. Instead of per-event emails, send a daily digest of upcoming games and their status.

**Warning signs:**
- No `notified_at` or notification tracking on the game record
- Notification logic triggers on every roster change without checking previous notification state
- No debounce or cooldown mechanism in the notification service

**Phase to address:**
Phase 1/2 (Notifications). Design the notification state machine before implementing any email sending.

---

### Pitfall 7: Google OAuth2 Token and Session Mismanagement

**What goes wrong:**
Multiple failure modes: (1) Storing Google access tokens in localStorage where they can be stolen via XSS. (2) Not handling token refresh, so users get silently logged out. (3) Not validating the Google ID token server-side, trusting the frontend's claim of who the user is. (4) Not handling the case where a user revokes app access in their Google account.

**Why it happens:**
OAuth2 is deceptively complex. Tutorials often show the happy path only. Developers copy-paste without understanding the security implications.

**How to avoid:**
- Use `passport-google-oauth20` with Express sessions (or a session-based approach). Store the session ID in an httpOnly, secure cookie -- never expose tokens to the frontend.
- Validate the Google ID token on the server on every authentication. Do not trust frontend-provided user info.
- Store refresh tokens in the database. Implement token refresh logic.
- Handle the "user revoked access" case: catch the token refresh failure and force re-authentication.
- Set a reasonable session expiry (e.g., 7 days) with rolling refresh.
- For this project (friend group, ~30 users), keep it simple: use server sessions backed by PostgreSQL (`connect-pg-simple`), not JWTs.

**Warning signs:**
- Tokens stored in localStorage or sessionStorage
- No server-side token validation
- No session expiry or refresh mechanism
- Users report being randomly logged out with no clear error

**Phase to address:**
Phase 1 (Authentication). Get this right first -- everything depends on it.

---

### Pitfall 8: Automated Schedule Creates Ghost Games

**What goes wrong:**
The recurring schedule creates a game call automatically (e.g., every Tuesday morning for Wednesday training). But holidays, venue closures, or admin cancellations are not accounted for. Players join ghost games that will not happen. Or the cron job fails silently and no game is created, leaving players confused.

**Why it happens:**
Automated scheduling is treated as a "set and forget" cron job without considering exceptions, monitoring, or the admin override flow.

**How to avoid:**
- Auto-created games should default to "draft" or "pending" status. Admins get a notification to confirm or cancel the auto-created game.
- Alternatively: auto-create with "active" status but make cancellation easy and prominent in the admin UI.
- Add a simple monitoring mechanism: if the scheduled job fails, send an alert to admins (even just a log entry they can check).
- Allow admins to set "blackout dates" when no auto-creation happens.
- Use a reliable scheduler: `node-cron` for simple cases, or a database-backed job queue (e.g., `pg-boss`) for resilience against server restarts.

**Warning signs:**
- Cron job has no error handling or logging
- No admin confirmation step for auto-created games
- No way to skip specific dates in the recurring schedule
- Server restart causes missed or duplicate game creation

**Phase to address:**
Phase 2/3 (Automated scheduling). This is a convenience feature that should come after manual game creation is solid.

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Inline SQL strings instead of query builder | Faster initial development | SQL injection risk, harder refactoring, no type safety | Never -- use parameterized queries from day one |
| No database migrations (manual schema changes) | Faster iteration | Cannot reproduce environments, deployment breaks | Never -- use a migration tool (e.g., `node-pg-migrate`) from day one |
| Storing all state in memory (game roster cache) | Fast reads | Lost on server restart, inconsistent with DB | Only for read-through cache, never as source of truth |
| Skipping input validation on "trusted" admin endpoints | Faster admin feature development | Admin accounts get compromised or bugs cause bad data | Only in early prototyping, add validation before Phase 2 |
| Polling for real-time updates instead of SSE/WebSocket | Simpler implementation | Higher server load, stale UI | Acceptable for this project's scale (~30 users). Polling every 30s is fine |
| Single admin role instead of granular permissions | Simpler auth logic | All admins can do everything | Acceptable -- only 2-3 admins who are friends |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Google OAuth2 | Not setting `prompt: 'select_account'` -- returning users cannot switch accounts | Always include `prompt: 'select_account'` in the auth URL for multi-account support |
| Google OAuth2 | Not requesting `offline` access -- cannot refresh tokens | Set `access_type: 'offline'` to receive a refresh token |
| Google OAuth2 | Redirect URI mismatch between dev/prod environments | Use environment variables for redirect URIs, register all environments in Google Console |
| Resend/SendGrid | Sending emails synchronously in the request handler -- slow responses | Queue emails asynchronously. For this scale, even `setImmediate` or a simple in-process queue suffices |
| Resend/SendGrid | Not handling bounce/complaint webhooks | Register webhook handlers to mark invalid emails, prevent repeated bounces |
| PostgreSQL | Not using connection pooling | Use `pg` library's built-in `Pool` with appropriate `max` connections (10-20 for this scale) |
| PostgreSQL | Not setting statement timeout | Set `statement_timeout` to prevent long-running queries from blocking the pool |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| N+1 queries in rankings/stats pages | Rankings page loads slowly, DB CPU spikes | Use aggregation queries (`GROUP BY`, window functions) instead of fetching per-player | At 50+ games with stats -- moderate data volume |
| Recalculating rankings on every page load | Increasing response times as games accumulate | Use materialized views or a `player_stats_summary` table updated after each game finalization | At 100+ games |
| Loading full game history for "upcoming games" view | Slow dashboard load | Filter by date in the query (`WHERE game_date >= NOW()`), add index on `game_date` | At 200+ total games |
| No index on `game_roster(game_id)` | Join/leave operations slow down | Add indexes on foreign keys and frequently queried columns from the start | At 50+ games with full rosters |

Note: this project serves ~30 players playing 2x/week. Performance is unlikely to be a real problem for years. Do not over-optimize, but do use sensible query patterns and indexes from the start.

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Exposing player tier data in API responses | Players see hidden skill ratings, causing social friction | Only return tier data in admin-specific endpoints. Test with browser dev tools that no tier data leaks in player-facing responses |
| No authorization check on game management endpoints | Any logged-in player can edit/delete games or change other players' stats | Middleware that checks `isAdmin` on all write operations for game management |
| Trusting client-supplied player ID for actions | Player A can join/leave/vote as Player B | Always derive the acting player ID from the server session, never from request body |
| No rate limiting on join/leave actions | Automated or rage-clicking causes roster chaos | Add basic rate limiting (e.g., max 5 roster changes per minute per player) |
| CSRF on state-changing endpoints | Forged requests from malicious sites | Use CSRF tokens for form submissions, or rely on SameSite cookies + JSON API with CORS |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| No clear indication of roster position on waiting list | Players do not know if they are 1st or 10th in line | Show waiting list position: "You are #2 on the waiting list" |
| Game call shows only a number (e.g., "10/12") without names | Players cannot see who else is coming, which is the main motivation to join | Show the full roster with names. This is a friend group -- they want to see who is playing |
| Requiring too many clicks to join a game | Players abandon the flow if it takes more than 2 taps | One-click join from the game list. No confirmation dialog for joining (add one for leaving) |
| Showing all historical games on the main view | Dashboard becomes cluttered and slow | Default view: upcoming games only. Past games in a separate tab/section |
| Not showing game status clearly (confirmed vs needs-more-players) | Players do not know if the game is actually happening | Use clear visual indicators: green (confirmed/enough players), yellow (close to minimum), red (needs more players) |
| Ball-bringing flag buried in game details | Nobody remembers to bring a ball | Show "Who's bringing a ball?" prominently on the game card. Highlight if nobody has volunteered |

## "Looks Done But Isn't" Checklist

- [ ] **Join/Leave:** Works with 1 user but fails under concurrent joins -- test with parallel requests hitting the same game
- [ ] **Waiting list:** Promotion works when 1 person leaves, but what about when 3 people leave simultaneously?
- [ ] **Email notifications:** Sent correctly, but are they actually delivered? Check spam folders, verify sender domain (SPF/DKIM)
- [ ] **OAuth login:** Works in dev but redirect URIs are wrong in production -- test the full flow in staging
- [ ] **Stats page:** Shows correct data for 1 game but aggregation is wrong across multiple games -- test with 10+ games of data
- [ ] **Recurring schedule:** Creates games correctly but does not handle server restarts, timezone changes, or daylight saving time transitions
- [ ] **Team generator:** Produces balanced teams but leaks tier data in the API response -- inspect the raw response with dev tools
- [ ] **Rankings:** Sorted correctly but ties are not handled -- test with players who have identical stats
- [ ] **Admin actions:** Work for the admin but are accessible to non-admin players via direct API calls -- test authorization on every endpoint
- [ ] **Game cancellation:** Cancels the game but does not notify players who already joined

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Roster over-cap (race condition) | LOW | Run a query to find games exceeding cap, move excess players to waiting list by join timestamp, notify affected players |
| Corrupted stats (no validation) | MEDIUM | Add validation rules, write a migration script to flag/fix inconsistent records, require admin review of flagged games |
| Leaked tier data | HIGH (social) | Cannot undo what players have seen. Apologize, reset tiers, consider if balanced teams feature is worth the risk |
| OAuth misconfiguration in production | LOW | Fix redirect URIs in Google Console. Users just need to log in again |
| Notification spam incident | LOW | Apologize to players, fix debouncing logic, mark affected games as "notified" to prevent repeats |
| Ghost games from scheduler | LOW | Cancel ghost games, notify players. Add admin confirmation step going forward |
| Missing database migrations | HIGH | Reconstruct migration history from current schema. Painful but necessary to prevent it getting worse |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Roster race condition | Phase 1 (Core roster) | Load test: 10 concurrent join requests on a game with 1 spot left. Exactly 1 succeeds, rest go to waiting list |
| Waiting list promotion cascade | Phase 1 (Core roster) | Test: 3 players leave simultaneously. Exactly 3 waiting list players promoted, in correct order |
| Notification flapping | Phase 1-2 (Notifications) | Test: player joins (hits minimum), leaves, rejoins within 5 minutes. Only 1 "minimum reached" email sent |
| OAuth token mismanagement | Phase 1 (Auth) | Security review: no tokens in localStorage, httpOnly cookies, server-side validation |
| Self-reported stats without guardrails | Phase 2 (Stats) | Test: submit goals exceeding game result total. Server rejects with clear error |
| MVP vote manipulation | Phase 2 (MVP voting) | Test: non-attendee tries to vote. Server rejects. Player tries double vote. Server rejects |
| Hidden tier leakage | Phase 3 (Team generator) | Security review: inspect all API responses accessible to non-admin players for tier data |
| Ghost games from scheduler | Phase 3 (Automation) | Test: disable scheduler, restart server, verify no duplicate games. Test blackout dates |

## Sources

- PostgreSQL concurrency documentation (advisory locks, SELECT FOR UPDATE, serializable transactions)
- Google OAuth2 official documentation (token refresh, offline access, redirect URI configuration)
- Express.js session management patterns (connect-pg-simple, httpOnly cookies)
- General software engineering experience with concurrent state mutations in booking/reservation systems
- Note: WebSearch was unavailable during this research. Pitfalls are based on well-established software engineering patterns (concurrency, OAuth, notification design, data integrity) that are stable across years. Confidence remains HIGH for these patterns.

---
*Pitfalls research for: Futsal team management platform (Partio a do Gole)*
*Researched: 2026-03-13*
