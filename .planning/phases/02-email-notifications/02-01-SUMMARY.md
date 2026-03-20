---
phase: 02-email-notifications
plan: 01
subsystem: api
tags: [resend, hmac, notifications, debounce, email, drizzle, vitest]

# Dependency graph
requires:
  - phase: 01-core-coordination-loop
    provides: users schema, email service, games/roster routes, auth middleware
provides:
  - Notification service with debounce for 4 notification types
  - Extended email service with Spanish HTML templates, HMAC unsubscribe tokens, batch send
  - Settings router with GET/PATCH notifications and one-click unsubscribe
  - Schema migration adding emailNotifications column to users
affects: [02-email-notifications]

# Tech tracking
tech-stack:
  added: [date-fns/locale/es]
  patterns: [fire-and-forget notifications, HMAC-signed unsubscribe tokens, in-memory debounce map, batch email send]

key-files:
  created:
    - backend/src/services/notifications.ts
    - backend/src/routes/settings.ts
    - backend/src/__tests__/notifications.test.ts
  modified:
    - backend/src/db/schema.ts
    - backend/src/services/email.ts
    - backend/src/routes/games.ts
    - backend/src/routes/roster.ts
    - backend/src/app.ts
    - backend/src/__tests__/roster.test.ts

key-decisions:
  - "HMAC-signed unsubscribe tokens using SESSION_SECRET -- no DB storage needed"
  - "In-memory Map-based debounce with 30s window for threshold and promotion notifications"
  - "Waitlist promotion sends individual email via emails.send rather than batch.send"
  - "Unsubscribe endpoint at /api/settings/unsubscribe -- no auth required, HMAC validates identity"

patterns-established:
  - "Fire-and-forget notifications: call .catch() after res.json() to avoid blocking API response"
  - "Debounce pattern: debounceNotification(key, delayMs, callback) with in-memory timer Map"
  - "Notification recipient queries filter emailNotifications=true at DB level"
  - "Spanish email templates with inline HTML, game details block, CTA button, unsubscribe footer"

requirements-completed: [NOTF-01, NOTF-02, NOTF-03, NOTF-04]

# Metrics
duration: 17min
completed: 2026-03-20
---

# Phase 2 Plan 1: Email Notifications Backend Summary

**Complete notification backend with 4 Spanish email types, HMAC unsubscribe, debounced threshold/promotion triggers, and settings API**

## Performance

- **Duration:** 17 min
- **Started:** 2026-03-20T16:08:40Z
- **Completed:** 2026-03-20T16:26:05Z
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments
- All 4 notification types (new game, threshold reached, threshold dropped, waitlist promotion) implemented with correct recipient targeting
- Debounce prevents duplicate emails within 30s window for threshold and promotion notifications
- HMAC-signed one-click unsubscribe tokens -- no DB storage, no login required
- Settings API for toggling notification preference on/off
- 22 new notification tests + all 72 tests passing with zero regressions

## Task Commits

Each task was committed atomically:

1. **Task 1: Create notification test scaffold and core notification service** - `4de5811` (feat)
2. **Task 2: Hook notification triggers into routes and add settings/unsubscribe endpoints** - `6f96ef0` (feat)

## Files Created/Modified
- `backend/src/db/schema.ts` - Added emailNotifications boolean column to users table
- `backend/src/services/email.ts` - Extended with HMAC tokens, 4 Spanish HTML builders, batch send helper
- `backend/src/services/notifications.ts` - New: debounce, 4 notification trigger functions with recipient queries
- `backend/src/routes/games.ts` - Hooked notifyNewGame fire-and-forget after game creation
- `backend/src/routes/roster.ts` - Hooked threshold detection and promotion notifications after join/leave
- `backend/src/routes/settings.ts` - New: GET/PATCH /notifications + GET /unsubscribe endpoints
- `backend/src/app.ts` - Mounted settingsRouter at /api/settings
- `backend/src/__tests__/notifications.test.ts` - New: 22 tests covering all notification types
- `backend/src/__tests__/roster.test.ts` - Updated mock responses for new transaction shape

## Decisions Made
- HMAC-signed unsubscribe tokens using SESSION_SECRET -- stateless, no DB table needed
- In-memory Map-based debounce (30s) -- sufficient for single-process Node; would need Redis for multi-process
- Waitlist promotion uses individual email send rather than batch (single recipient)
- Unsubscribe at /api/settings/unsubscribe with no auth -- HMAC token proves identity
- Exported getResendClient, frontendUrl, fromEmail from email.ts for reuse in notifications.ts

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated roster test mocks for new transaction shape**
- **Found during:** Task 2 (Hook notifications into routes)
- **Issue:** Leave handler transaction now queries game and confirmed count before deletion, breaking existing test mock response sequence
- **Fix:** Added game and confirmedCount mock responses to all leave test cases, added notifications mock
- **Files modified:** backend/src/__tests__/roster.test.ts
- **Verification:** All 72 tests pass
- **Committed in:** 6f96ef0 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Necessary fix for test compatibility with new transaction shape. No scope creep.

## Issues Encountered
- Pre-existing TypeScript errors in services.test.ts and env.ts (not caused by this plan's changes) -- logged but not fixed per scope boundary rules

## User Setup Required
None - no external service configuration required. Existing RESEND_API_KEY env var is reused.

## Next Phase Readiness
- Backend notification system complete, ready for frontend settings page (Plan 02)
- All notification triggers hooked into existing routes
- Settings API available for frontend consumption

---
*Phase: 02-email-notifications*
*Completed: 2026-03-20*
