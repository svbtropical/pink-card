---
phase: 01-core-coordination-loop
verified: 2026-03-20T13:40:00Z
status: gaps_found
score: 6/7 success criteria verified
gaps:
  - truth: "A player who signs up with email receives a verification email and must verify before accessing the app"
    status: partial
    reason: "The backend POST /api/auth/resend-verification endpoint is missing. The frontend calls api.resendVerification() from both the verify-email pending screen and error screen, but this route does not exist in backend/src/routes/auth.ts. Email verification itself works (createToken + sendVerificationEmail on register is wired), but the resend path will 404."
    artifacts:
      - path: "backend/src/routes/auth.ts"
        issue: "No POST /resend-verification route defined. The file ends at POST /logout with no resend handler."
    missing:
      - "Add POST /api/auth/resend-verification route to backend/src/routes/auth.ts that accepts { email }, finds the user, creates a new email_verification token (replacing any existing one), and calls sendVerificationEmail()"
---

# Phase 1: Core Coordination Loop Verification Report

**Phase Goal:** Dual authentication (Google OAuth2 + email/password with verification and password reset), game management (create, edit, cancel, view upcoming and past), and roster operations (join, leave, cap enforcement, waitlist with auto-promotion, minimum player threshold, ball-bringing flag). This is the full loop from signup to "I'm playing Thursday."
**Verified:** 2026-03-20T13:40:00Z
**Status:** gaps_found
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A player can sign in with Google account (name/avatar from Google) OR create email/password account with display name | VERIFIED | `passport.ts` Google strategy creates user with googleId/displayName/avatarUrl; auth.ts register stores displayName; login page has Google button + email form |
| 2 | Email signup requires verification before accessing the app | PARTIAL | `isVerified` middleware blocks unverified users; `createToken` + `sendVerificationEmail` called on register; but `POST /api/auth/resend-verification` endpoint is MISSING from auth.ts — resend path 404s |
| 3 | Player can reset a forgotten password via an email link | VERIFIED | `POST /api/auth/request-reset` creates password_reset token + sends email; `POST /api/auth/reset-password` consumes token and updates passwordHash; reset-password page handles both modes |
| 4 | Player's session persists across browser refreshes without re-authenticating | VERIFIED | Layout calls `authStore.checkSession()` on mount which calls `GET /api/auth/me`; session cookie set with 30-day maxAge httpOnly; NOTE: MemoryStore used (sessions lost on server restart, but browser-refresh persistence works within a server run) |
| 5 | Multiple admins can be designated; any admin can create/edit/cancel a game with all required fields | VERIFIED | `adminRouter` has promote endpoint; first-user bootstrap in both register and Google strategy; games API with isAdmin guard; format/category/maxPlayers all validated with Zod; admin/games page UI with full form |
| 6 | Player can view upcoming games, join, see roster/waitlist/counts/threshold, leave — with auto-promotion | VERIFIED | GET /api/games (upcoming/past), POST /api/games/:id/join (confirmed/waitlisted), DELETE /api/games/:id/leave with transactional auto-promotion, GET /api/games/:id/roster with all counts; games list + detail pages wired; SSE real-time updates via EventSource |
| 7 | Player can view past games with results and attendance | VERIFIED | GET /api/games?status=past returns completed/cancelled games ordered by date desc; game detail page shows read-only view for past games with score display if scoreHome/scoreAway set; history tab in games list |

**Score:** 6/7 truths verified (1 partial — resend-verification endpoint missing)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `backend/src/db/schema.ts` | All table definitions (users, games, gamePlayers, inviteTokens, verificationTokens) | VERIFIED | All 5 tables present; SQLite dialect (libsql) after intentional pg→sqlite refactor |
| `backend/src/app.ts` | Express app with session, passport, middleware | VERIFIED | helmet, cors, session (MemoryStore), passport.initialize/session, all routers mounted |
| `frontend/src/lib/api/client.ts` | Typed fetch wrapper with credentials:include | VERIFIED | apiFetch with credentials:'include', 401 handling, all api methods present |
| `backend/src/middleware/auth.ts` | isAuthenticated, isAdmin, isVerified guards | VERIFIED | All 3 guards exported; isVerified passes Google users regardless of emailVerified |
| `backend/src/config/passport.ts` | Google OAuth2 + Local strategies | VERIFIED | Both strategies registered; first-user bootstrap; Google account linking by email |
| `backend/src/routes/auth.ts` | Auth routes: register, login, Google OAuth, verify-email, reset-password, me, logout | PARTIAL | All routes present EXCEPT POST /resend-verification |
| `backend/src/services/email.ts` | sendVerificationEmail, sendPasswordResetEmail | VERIFIED | Both exported; Resend client with dev-mode console fallback |
| `backend/src/services/tokens.ts` | createToken, validateToken, consumeToken | VERIFIED | All 3 functions exported; 24h/1h TTL; nanoid(64) |
| `backend/src/routes/invite.ts` | Invite link generation and validation | VERIFIED | POST /generate (admin only), GET /validate/:token |
| `backend/src/routes/games.ts` | Game CRUD: create, list, get, update, cancel | VERIFIED | All 5 routes; getMinPlayers utility exported |
| `backend/src/routes/roster.ts` | join, leave, roster, ball toggle, SSE events | VERIFIED | All 5 routes; transactional join/leave; auto-promotion on leave |
| `backend/src/services/sse.ts` | gameEventEmitter, sseHandler, broadcastRosterUpdate | VERIFIED | EventEmitter with 100 listener limit; sseHandler sets SSE headers; broadcastRosterUpdate emits roster:${gameId} |
| `frontend/src/lib/stores/auth.svelte.ts` | Shared auth state with Svelte 5 $state | VERIFIED | Module-level $state; checkSession, login, register, logout; isAdmin/isVerified getters |
| `frontend/src/routes/login/+page.svelte` | Login page with Google button + email/password form | VERIFIED | Google <a href="/api/auth/google"> at top, divider, email/password form below |
| `frontend/src/routes/register/+page.svelte` | Registration page with all fields + invite token | VERIFIED | displayName, email, password, confirmPassword; invite token from URL searchParams |
| `frontend/src/routes/verify-email/+page.svelte` | Email verification handling both modes | VERIFIED | pending mode (check email + resend UI) and token mode (auto-verify on mount); NOTE: resend calls backend endpoint that doesn't exist |
| `frontend/src/routes/reset-password/+page.svelte` | Password reset request and completion | VERIFIED | Two modes: no token (request form) and token (set new password form) |
| `frontend/src/routes/games/+page.svelte` | Games list with Upcoming/History tabs | VERIFIED | Tab switching; GameCard for upcoming; simpler list for history; admin create button |
| `frontend/src/routes/games/[id]/+page.svelte` | Game detail with roster, join/leave, SSE | VERIFIED | Loads game, SSE EventSource in $effect, Join/Leave/Join Waitlist toggle, ball toggle, admin edit/cancel |
| `frontend/src/lib/components/GameCard.svelte` | Game card with progress bar, avatars, ball indicator | VERIFIED | Date, location, format/category badges, ProgressBar, avatar circles, ball indicator |
| `frontend/src/lib/components/RosterList.svelte` | Roster display confirmed/waitlisted | VERIFIED | Numbered confirmed slots with avatar/name/ball icon; waitlist section with positions; empty slot placeholders |
| `frontend/src/lib/components/ProgressBar.svelte` | Min-player progress bar with status text | VERIFIED | Fills toward minPlayers; "Min reached" (green) or "Need X more" (amber); X/Y count |
| `frontend/src/routes/admin/games/+page.svelte` | Admin game create/edit/cancel form | VERIFIED | Full form with date/time/location/format/category/maxPlayers; edit mode via ?edit= URL param; cancel with confirmation dialog |
| `frontend/src/lib/components/NavBar.svelte` | Navigation bar with user info, admin links, logout | VERIFIED | App name, user avatar/initial, admin badge, Games link, Create Game and Invite Link for admins, logout, responsive hamburger |
| `frontend/src/routes/+page.svelte` | Root redirect to /games | VERIFIED | goto('/games') in $effect |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `frontend/vite.config.ts` | `backend (localhost:3000)` | Vite proxy for /api | WIRED | `server.proxy: { '/api': 'http://localhost:3000' }` |
| `backend/src/app.ts` | `backend/src/db/index.ts` | Database connection import | WIRED | `import ... db` used directly; all routers import from db/index |
| `backend/src/routes/auth.ts` | `backend/src/config/passport.ts` | passport.authenticate calls | WIRED | `passport.authenticate('local', ...)` and `passport.authenticate('google', ...)` in auth.ts |
| `backend/src/routes/auth.ts` | `backend/src/services/email.ts` | sendVerificationEmail, sendPasswordResetEmail | WIRED | Both imported and called on register and request-reset |
| `backend/src/routes/auth.ts` | `backend/src/services/tokens.ts` | createToken, consumeToken | WIRED | Both imported and called in register, verify-email, request-reset, reset-password |
| `backend/src/app.ts` | `backend/src/routes/auth.ts` | Router mount at /api/auth | WIRED | `app.use('/api/auth', authRouter)` |
| `backend/src/routes/roster.ts` | `backend/src/services/sse.ts` | broadcastRosterUpdate after join/leave/ball | WIRED | `broadcastRosterUpdate(gameId, ...)` called after each mutation |
| `backend/src/routes/roster.ts` | `backend/src/db/schema.ts` | Transactional join/leave | WIRED | `db.transaction(async (tx) => {...})` in both join and leave; SQLite serializes writes |
| `frontend/src/routes/+layout.svelte` | `/api/auth/me` | Fetch on mount via checkSession | WIRED | `authStore.checkSession()` in onMount; checkSession calls `api.getMe()` |
| `frontend/src/routes/login/+page.svelte` | `/api/auth/google` | `<a href="/api/auth/google">` | WIRED | Direct link to backend OAuth initiation |
| `frontend/src/lib/stores/auth.svelte.ts` | `frontend/src/routes/+layout.svelte` | authStore consumed by layout for auth gating | WIRED | Layout imports authStore; $effect redirects when not loading and user is null |
| `frontend/src/routes/games/[id]/+page.svelte` | `/api/games/:id/events` | EventSource for SSE | WIRED | `new EventSource('/api/games/${gameId}/events')` in $effect |
| `frontend/src/routes/games/[id]/+page.svelte` | `/api/games/:id/join` | POST on Join button click | WIRED | `api.joinGame(gameId)` called in handleJoin |
| `frontend/src/routes/games/+page.svelte` | `/api/games` | Fetch games list | WIRED | `gamesStore.fetchGames(status)` calls `api.getGames(status)` |
| `frontend/src/lib/components/GameCard.svelte` | `frontend/src/lib/components/ProgressBar.svelte` | Render progress bar inside card | WIRED | `<ProgressBar>` imported and rendered in GameCard |
| `frontend/src/routes/+layout.svelte` | `frontend/src/lib/components/NavBar.svelte` | Render navbar for authenticated users | WIRED | `<NavBar />` rendered when `showNavbar` is true |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| AUTH-01 | 01-02, 01-04, 01-06 | User can log in with Google OAuth2 | SATISFIED | Passport Google strategy; /api/auth/google route; login page Google button |
| AUTH-02 | 01-02, 01-04, 01-06 | User can create account with email/password | SATISFIED | POST /api/auth/register with Argon2 hash; register page |
| AUTH-03 | 01-02, 01-04, 01-06 | User receives email verification after signup | PARTIAL | Verification token created and email sent on register; verify-email page processes token; BUT resend-verification endpoint missing on backend |
| AUTH-04 | 01-02, 01-04, 01-06 | User can reset password via email link | SATISFIED | POST /api/auth/request-reset and /reset-password; reset-password page |
| AUTH-05 | 01-02, 01-04, 01-06 | User profile (name, avatar) pulled from Google | SATISFIED | Google strategy saves displayName + avatarUrl from profile |
| AUTH-06 | 01-02, 01-04, 01-06 | User can set display name when signing up with email | SATISFIED | displayName field in register schema; stored in users table |
| AUTH-07 | 01-01, 01-04, 01-06 | User session persists across browser refresh | SATISFIED | 30-day httpOnly session cookie; layout calls checkSession on mount |
| AUTH-08 | 01-01, 01-06 | Admin role exists with ability to create/manage games | SATISFIED | role enum in schema; isAdmin middleware; first-user bootstrap |
| AUTH-09 | 01-02, 01-06 | Multiple admins can be designated | SATISFIED | POST /api/admin/promote/:userId endpoint |
| GAME-01 | 01-03, 01-05, 01-06 | Admin can create game with date, time, location, max players | SATISFIED | POST /api/games with Zod validation; admin/games form |
| GAME-02 | 01-03, 01-05, 01-06 | Game specifies type: 5v5, 7v7, or 11v11 | SATISFIED | format enum in schema and createGameSchema |
| GAME-03 | 01-03, 01-05, 01-06 | Game specifies category: training or match | SATISFIED | category enum in schema and createGameSchema |
| GAME-04 | 01-03, 01-05, 01-06 | Admin can edit or cancel a game | SATISFIED | PUT /api/games/:id (edit), DELETE /api/games/:id (soft cancel); admin/games edit mode |
| GAME-05 | 01-03, 01-05, 01-06 | Players can view upcoming game calls | SATISFIED | GET /api/games?status=upcoming; games list page with GameCards |
| GAME-06 | 01-03, 01-05, 01-06 | Players can view past games with results and attendance | SATISFIED | GET /api/games?status=past; history tab; past game detail with score display |
| ROST-01 | 01-03, 01-05, 01-06 | Player can join an upcoming game | SATISFIED | POST /api/games/:id/join; Join Game button on detail page |
| ROST-02 | 01-03, 01-05, 01-06 | Player can leave a game | SATISFIED | DELETE /api/games/:id/leave; Leave Game button |
| ROST-03 | 01-03, 01-05, 01-06 | Roster enforces max player cap | SATISFIED | confirmedCount < maxPlayers check in transactional join |
| ROST-04 | 01-03, 01-05, 01-06 | Players beyond cap placed on waiting list | SATISFIED | Waitlisted insert with position when confirmedCount >= maxPlayers |
| ROST-05 | 01-03, 01-05, 01-06 | First waitlisted player auto-promoted when confirmed player leaves | SATISFIED | Transactional leave finds lowest waitlistPosition and promotes; re-numbers remaining |
| ROST-06 | 01-03, 01-05, 01-06 | Minimum player threshold based on format | SATISFIED | getMinPlayers(format) returns 10/14/22; thresholdMet computed in API responses |
| ROST-07 | 01-03, 01-05, 01-06 | Players can see confirmed, waitlisted, and counts | SATISFIED | GET /api/games/:id/roster returns grouped arrays with counts; RosterList component |
| ROST-08 | 01-03, 01-05, 01-06 | Player can flag they are bringing a ball | SATISFIED | PATCH /api/games/:id/ball; ball toggle button on confirmed user row |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `backend/src/app.ts` | 31 | Session uses MemoryStore (comment: "MemoryStore for dev") | Warning | Sessions lost on server restart; acceptable for development; should be replaced with libsql/SQLite-backed store before production |
| `frontend/src/lib/api/client.ts` | 26 | `Game` interface declares `waitlistedCount: number` but backend list endpoint does not return this field | Info | No runtime impact (field unused in templates); minor TypeScript type inaccuracy |

### Human Verification Required

#### 1. Google OAuth2 Flow

**Test:** Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, start both servers, click "Sign in with Google" on the login page.
**Expected:** Redirected to Google consent screen, after approval redirected back to the app as a logged-in user with display name and avatar from Google account visible in the navbar.
**Why human:** Cannot verify OAuth2 redirect flow or Google profile data rendering programmatically without live credentials.

#### 2. SSE Real-Time Roster Updates

**Test:** Open the same game detail page in two browser tabs. In tab 1, click "Join Game". Watch tab 2.
**Expected:** Tab 2 roster updates within 1-2 seconds without manual refresh, showing the new player in the confirmed list.
**Why human:** EventSource connection, server-push event delivery, and UI reactivity require a running application to verify.

#### 3. Auto-Promotion Toast Notification

**Test:** Fill a game to max capacity with test accounts. Have one confirmed player leave. The first waitlisted player's tab should show a toast.
**Expected:** Toast notification "You've been promoted to the confirmed roster!" appears for the auto-promoted player.
**Why human:** Toast timing and SSE-triggered state transition require running application with multiple sessions.

#### 4. Resend Verification Email (BLOCKED)

**Test:** Register with email/password, navigate to /verify-email?pending=true, enter your email in the resend field, click "Resend".
**Expected:** Success toast and another verification email sent.
**Why human (currently blocked):** Backend endpoint POST /api/auth/resend-verification is missing — this will return 404. This needs to be fixed before human testing is possible.

#### 5. Email Delivery (Resend Service)

**Test:** Configure RESEND_API_KEY in .env, register with a real email address, check inbox.
**Expected:** Verification email arrives with working link; password reset email arrives with working link.
**Why human:** Cannot verify external email delivery without live Resend credentials and a real email inbox.

### Gaps Summary

**One gap blocks complete goal achievement:** The `POST /api/auth/resend-verification` endpoint is not implemented in `backend/src/routes/auth.ts`. The frontend (`api.resendVerification` in `client.ts`) and the verify-email page both call this endpoint for users who need a new verification link (either on the pending screen or when a token expires). All calls to this endpoint will receive a 404 from Express.

This is a narrow implementation gap — the verification token creation infrastructure (`createToken`, `sendVerificationEmail`) already exists. The missing piece is a route handler that accepts `{ email }`, looks up the user, creates a new `email_verification` token, and calls `sendVerificationEmail`. The route should also invalidate any existing pending verification tokens for that user to prevent token accumulation.

The rest of Phase 1 is comprehensively implemented. All 50 backend tests pass. The frontend compiles with zero errors. All critical wiring paths are connected. The gap is surgical and isolated to a single missing route handler.

---

_Verified: 2026-03-20T13:40:00Z_
_Verifier: Claude (gsd-verifier)_
