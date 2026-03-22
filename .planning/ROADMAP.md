# Roadmap: Partio a do Gole

## Overview

This roadmap delivers a futsal team coordination platform in four phases. Phase 1 builds the entire core loop: dual authentication (Google OAuth2 and email/password with verification), game management, and roster operations -- the minimum needed to replace WhatsApp coordination. Phase 2 adds email notifications to drive engagement without requiring users to check the app unprompted. Phase 3 introduces post-game stats, MVP voting, and rankings to create a persistent competition narrative. Phase 4 closes with admin automation (recurring schedules) and team generation (random and balanced).

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Core Coordination Loop** - Dual auth (Google OAuth2 + email/password with verification), game management, and roster with cap/waitlist so players can see games, join, and know if there are enough people (completed 2026-03-20)
- [x] **Phase 2: Email Notifications** - Transactional emails that pull players back to the app when games are created, thresholds change, or they get promoted from waitlist (completed 2026-03-21)
- [x] **Phase 3: Post-Game Engagement** - Self-reported stats, MVP voting, cumulative rankings, and leaderboards (completed 2026-03-21)
- [x] **Phase 4: Automation and Team Generation** - Recurring schedule automation and random/balanced team generators with hidden tiers (completed 2026-03-22)

## Phase Details

### Phase 1: Core Coordination Loop
**Goal**: Players can sign up (via Google or email/password with verification), see upcoming games, join or leave with enforced roster limits, and know whether enough people are confirmed to play
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-07, AUTH-08, AUTH-09, GAME-01, GAME-02, GAME-03, GAME-04, GAME-05, GAME-06, ROST-01, ROST-02, ROST-03, ROST-04, ROST-05, ROST-06, ROST-07, ROST-08
**Success Criteria** (what must be TRUE):
  1. A player can sign in with their Google account and see their name and avatar pulled from Google, OR create an account with email/password and set a display name
  2. A player who signs up with email receives a verification email and must verify before accessing the app
  3. A player can reset a forgotten password via an email link
  4. A player's session persists across browser refreshes without re-authenticating
  5. Multiple admins (2-3) can be designated, and any admin can create a game call specifying date, time, location, format (5v5/7v7/11v11), category (training/match), and max players -- and can edit or cancel it
  6. A player can view upcoming games, join one, see the confirmed roster and waitlist with counts, see whether minimum player threshold is met, and leave if they change their mind -- with waitlisted players auto-promoted when a spot opens
  7. A player can view past games with results and who attended
**Plans**: 6 plans

Plans:
- [ ] 01-01-PLAN.md -- Project scaffolding, database schema, Express app, SvelteKit SPA setup
- [ ] 01-02-PLAN.md -- Authentication system (Passport strategies, auth routes, email verification, password reset, invite links)
- [ ] 01-03-PLAN.md -- Game management API and roster operations API with SSE real-time events
- [ ] 01-04-PLAN.md -- Frontend auth pages (login, register, verify-email, reset-password, auth store)
- [ ] 01-05-PLAN.md -- Frontend game pages (game list, game detail, roster UI, join/leave, admin game CRUD)
- [ ] 01-06-PLAN.md -- Navigation, integration polish, and end-to-end verification checkpoint

### Phase 2: Email Notifications
**Goal**: Players receive timely emails that inform them of new games, threshold changes, and waitlist promotions so they engage without manually checking the app
**Depends on**: Phase 1
**Requirements**: NOTF-01, NOTF-02, NOTF-03, NOTF-04
**Success Criteria** (what must be TRUE):
  1. All team members receive an email when a new game call is created
  2. All confirmed players for a game receive an email when the minimum player threshold is reached
  3. All confirmed players for a game receive an email when the player count drops below the minimum threshold
  4. A player promoted from waitlist to roster receives an email notifying them they are now confirmed
**Plans**: 2 plans

Plans:
- [ ] 02-01-PLAN.md -- Backend notification service, email templates, debounce, route hooks, settings/unsubscribe API, and tests
- [ ] 02-02-PLAN.md -- Frontend settings page, unsubscribe page, NavBar integration, and human verification

### Phase 3: Post-Game Engagement
**Goal**: Players can record what happened after a game -- goals, results, MVP -- and see cumulative rankings that turn casual play into a persistent friendly competition
**Depends on**: Phase 1
**Requirements**: STAT-01, STAT-02, STAT-03, STAT-04, STAT-05, STAT-06
**Success Criteria** (what must be TRUE):
  1. After a completed game, each attendee can self-report their goals scored and the game result (win/draw/loss) is recorded
  2. All attendees can vote for the best player of a game (cannot vote for themselves) and the MVP winner is stored
  3. Any player can view cumulative stats per player: games played, total goals, victories, and MVP awards
  4. Any player can view ranking leaderboards for most games played, top scorer, and most MVPs
**Plans**: 3 plans

Plans:
- [ ] 03-01-PLAN.md -- Backend schema (4 new tables), stats API (score/goals/MVP endpoints), rankings API (leaderboards/seasons)
- [ ] 03-02-PLAN.md -- Post-game detail page with inline score entry, goal reporting, and MVP voting components
- [ ] 03-03-PLAN.md -- Rankings tab with leaderboards and season filtering, enhanced history cards, human verification

### Phase 4: Automation and Team Generation
**Goal**: Admins can automate recurring game creation and generate fair teams -- randomly or balanced by hidden skill tiers -- removing manual coordination overhead on game day
**Depends on**: Phase 1, Phase 3
**Requirements**: GAME-07, GAME-08, TEAM-01, TEAM-02, TEAM-03, TEAM-04
**Success Criteria** (what must be TRUE):
  1. An admin can configure a recurring training schedule (day, time, location, format) and game calls are automatically created the day before in the morning
  2. An admin can randomly generate two teams from the confirmed roster for a game
  3. An admin can assign hidden skill tiers to players that are never visible to non-admin players in any UI or API response
  4. An admin can generate balanced teams using hidden tier data, producing fair splits without revealing tier information
**Plans**: 3 plans

Plans:
- [x] 04-01-PLAN.md -- Schema additions, recurring schedule CRUD API, and in-process scheduler service
- [x] 04-02-PLAN.md -- Team generation algorithms, tier management API, and tier-stripping security audit
- [x] 04-03-PLAN.md -- Frontend: schedule panel, team display, tier management page, NavBar updates, and verification

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Core Coordination Loop | 6/6 | Complete   | 2026-03-20 |
| 2. Email Notifications | 2/2 | Complete   | 2026-03-21 |
| 3. Post-Game Engagement | 3/3 | Complete   | 2026-03-21 |
| 4. Automation and Team Generation | 3/3 | Complete   | 2026-03-22 |
