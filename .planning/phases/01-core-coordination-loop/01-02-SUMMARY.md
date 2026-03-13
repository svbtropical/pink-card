---
phase: 01-core-coordination-loop
plan: 02
subsystem: auth
tags: [passport, google-oauth2, argon2, email-verification, password-reset, invite-system, express-router, supertest]

# Dependency graph
requires:
  - phase: 01-core-coordination-loop/01
    provides: "Express app skeleton with session/passport middleware, Drizzle schema, auth middleware guards"
provides:
  - "Google OAuth2 and Local passport strategies via configurePassport"
  - "Auth routes: register, login, verify-email, request-reset, reset-password, me, logout"
  - "Email service with Resend (verification + password reset)"
  - "Token service: createToken, validateToken, consumeToken"
  - "Invite link generation and validation (admin-only)"
  - "Admin promotion endpoint"
  - "First-user-is-admin bootstrap"
affects: [01-04, 01-05, 01-06]

# Tech tracking
tech-stack:
  added: []
  patterns: [passport-strategy-config, token-based-verification, dev-mode-email-fallback, zod-route-validation, supertest-with-mocked-db]

key-files:
  created:
    - backend/src/config/passport.ts
    - backend/src/routes/auth.ts
    - backend/src/routes/invite.ts
    - backend/src/routes/admin.ts
    - backend/src/services/tokens.ts
    - backend/src/services/email.ts
    - backend/src/__tests__/helpers/setup.ts
    - backend/src/__tests__/middleware.test.ts
    - backend/src/__tests__/services.test.ts
    - backend/src/__tests__/auth.test.ts
  modified:
    - backend/src/app.ts

key-decisions:
  - "Google strategy only registered when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set -- prevents startup crash in dev without credentials"
  - "Email service falls back to console.log when RESEND_API_KEY is not set -- enables local dev without external service"
  - "Request-reset always returns 200 to not leak whether email exists in database"
  - "Auth tests use mocked DB and services (not real DB) for fast unit-level integration testing"

patterns-established:
  - "Route validation pattern: zod schemas + validate middleware on each endpoint"
  - "Token flow: createToken -> email link -> consumeToken in verify/reset handlers"
  - "Passport custom callback pattern for login: passport.authenticate with (err, user, info) callback for granular status codes"
  - "Test pattern: vi.mock for db/services, supertest for HTTP-level route testing"

requirements-completed: [AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-09]

# Metrics
duration: 39min
completed: 2026-03-13
---

# Phase 1 Plan 02: Authentication System Summary

**Passport.js dual-auth (Google OAuth2 + local) with Argon2, email verification via Resend, password reset, invite links, and admin promotion -- 50 tests passing**

## Performance

- **Duration:** 39 min
- **Started:** 2026-03-13T19:36:41Z
- **Completed:** 2026-03-13T20:15:41Z
- **Tasks:** 2
- **Files modified:** 11

## Accomplishments
- Complete Passport.js configuration with Google OAuth2 strategy (user create/link by googleId/email) and Local strategy (Argon2 password verification, blocks unverified emails)
- Full auth API: register (first-user-admin, invite token), login, Google OAuth flow, email verification, password reset, /me, logout
- Token service (nanoid + DB) and email service (Resend with dev fallback) for verification and password reset flows
- Invite system: admin-only link generation with 7-day expiry, public validation endpoint
- 50 tests passing across 5 test files (middleware, services, auth routes, games, roster)

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement Passport strategies, token service, and email service** - `3ec5fbd` (feat)
2. **Task 2: Implement auth routes, invite system, and integration tests** - `cce44c5` (feat)

## Files Created/Modified
- `backend/src/config/passport.ts` - Google OAuth2 + Local strategies, serialize/deserialize
- `backend/src/routes/auth.ts` - All auth endpoints: register, login, verify-email, reset-password, me, logout
- `backend/src/routes/invite.ts` - Invite link generate (admin) and validate (public)
- `backend/src/routes/admin.ts` - Admin promotion endpoint
- `backend/src/services/tokens.ts` - createToken/validateToken/consumeToken with nanoid + expiry
- `backend/src/services/email.ts` - Resend wrapper with dev-mode console fallback
- `backend/src/__tests__/helpers/setup.ts` - Test DB helpers (createTestUser, cleanupTestData)
- `backend/src/__tests__/middleware.test.ts` - 8 unit tests for isAuthenticated/isAdmin/isVerified
- `backend/src/__tests__/services.test.ts` - 6 unit tests for token service + passport config
- `backend/src/__tests__/auth.test.ts` - 12 integration tests for auth/invite/admin routes
- `backend/src/app.ts` - Mounted authRouter, inviteRouter, adminRouter + configurePassport call

## Decisions Made
- Google strategy conditionally registered only when credentials are set, preventing startup crashes in dev environments without Google OAuth configured
- Email service uses console.log fallback when RESEND_API_KEY is not set, enabling full local development without external dependencies
- Password reset request always returns HTTP 200 regardless of email existence to prevent user enumeration attacks
- Auth tests use fully mocked DB and services rather than real database, keeping tests fast and infrastructure-free

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Vitest 4.x incompatible with Node 19.9 (styleText)**
- **Found during:** Task 1 (running first tests)
- **Issue:** Vitest 4.x depends on rolldown which imports `styleText` from `node:util`, unavailable in Node 19.9
- **Fix:** Vitest was already at v2.1.9 in committed package.json (previous plan had correct version); confirmed compatible
- **Files modified:** None
- **Verification:** `npx vitest run` executes successfully
- **Committed in:** N/A (no file changes needed)

---

**Total deviations:** 1 auto-investigated (1 blocking, resolved without changes)
**Impact on plan:** No scope changes. Vitest version was already compatible in the committed state.

## Issues Encountered
- app.ts already had auth route imports from a concurrent plan 01-03 execution that ran ahead -- no conflict, imports were identical to what this plan needed

## User Setup Required

External services require manual configuration for full functionality:

**Google OAuth2 (optional for dev):**
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from Google Cloud Console
- Add authorized redirect URI: `http://localhost:3000/api/auth/google/callback`

**Resend Email (optional for dev):**
- `RESEND_API_KEY` from Resend Dashboard
- Verify a sending domain or use `onboarding@resend.dev` for testing

Both services are optional for development -- the system degrades gracefully without them.

## Next Phase Readiness
- Auth API fully functional, ready for frontend auth pages (Plan 04)
- All middleware guards (isAuthenticated, isAdmin, isVerified) tested and ready for game/roster routes
- Token and email services available for any future verification flows
- Invite system ready for admin UI integration

## Self-Check: PASSED

---
*Phase: 01-core-coordination-loop*
*Completed: 2026-03-13*
