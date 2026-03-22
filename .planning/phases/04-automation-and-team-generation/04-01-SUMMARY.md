---
phase: 04-automation-and-team-generation
plan: 01
subsystem: api, database
tags: [drizzle, sqlite, express, zod, setInterval, scheduler, cron-like]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: "Express app, DB schema (users, games, gamePlayers), auth middleware, notifications service"
provides:
  - "recurringSchedules table for weekly auto-game configuration"
  - "users.tier column (default 2) for team generation"
  - "gamePlayers.team column (nullable A/B) for team assignment"
  - "GET/PUT /api/schedule endpoints for admin schedule management"
  - "In-process scheduler service that auto-creates training games"
affects: [04-02-team-generation, frontend-admin-panel]

# Tech tracking
tech-stack:
  added: []
  patterns: [in-process-scheduler-with-setInterval, single-row-upsert-pattern, day-before-creation-logic]

key-files:
  created:
    - backend/src/routes/schedule.ts
    - backend/src/services/scheduler.ts
    - backend/src/__tests__/schedule.test.ts
    - backend/src/__tests__/scheduler.test.ts
  modified:
    - backend/src/db/schema.ts
    - backend/src/app.ts
    - backend/src/server.ts

key-decisions:
  - "Schedule is single-row: PUT always replaces (delete all + insert)"
  - "Scheduler checks every 60min via setInterval, creates game day-before at hour >= 9 UTC"
  - "MaxPlayers derived from format: 5v5=12, 7v7=16, 11v11=24"
  - "Auto-created games use schedule.createdBy as game creator (no system user)"
  - "Idempotency via JS date-range filter on existing games with same location/format/category"

patterns-established:
  - "Single-row config pattern: delete all + insert for schedule upsert"
  - "In-process scheduler: startScheduler() on server boot with setInterval"

requirements-completed: [GAME-07, GAME-08]

# Metrics
duration: 5min
completed: 2026-03-22
---

# Phase 4 Plan 1: Recurring Schedule + Auto-Game Scheduler Summary

**Admin-managed recurring schedule with in-process scheduler that auto-creates training games the day before at 9AM UTC**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-22T11:03:20Z
- **Completed:** 2026-03-22T11:08:30Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- recurringSchedules table, users.tier column, gamePlayers.team column added to schema
- GET/PUT /api/schedule CRUD endpoints with admin guard and Zod validation
- In-process scheduler service with 60min check interval, idempotent game creation
- 16 new tests passing (9 schedule CRUD + 7 scheduler logic), 108 total tests green

## Task Commits

Each task was committed atomically:

1. **Task 1: Schema additions + recurring schedule CRUD API + tests**
   - `792ef60` (test: RED - failing schedule CRUD tests)
   - `261c9ea` (feat: GREEN - schema, route, passing tests)
2. **Task 2: In-process scheduler service + tests**
   - `63af551` (test: RED - failing scheduler tests)
   - `943da1b` (feat: GREEN - scheduler service, server integration, passing tests)

_TDD: Each task has RED (failing test) and GREEN (implementation) commits._

## Files Created/Modified
- `backend/src/db/schema.ts` - Added recurringSchedules table, users.tier, gamePlayers.team
- `backend/src/routes/schedule.ts` - GET/PUT /api/schedule with Zod validation
- `backend/src/services/scheduler.ts` - checkAndCreateGames + startScheduler with setInterval
- `backend/src/__tests__/schedule.test.ts` - 9 tests for schedule CRUD
- `backend/src/__tests__/scheduler.test.ts` - 7 tests for scheduler logic
- `backend/src/app.ts` - Mounted schedule router on /api/schedule
- `backend/src/server.ts` - Calls startScheduler() on server boot

## Decisions Made
- Schedule is single-row: PUT always replaces (delete all + insert) -- simplest pattern for single config
- Scheduler uses UTC hours for the 9AM check -- avoids timezone complexity
- MaxPlayers: 5v5=12, 7v7=16, 11v11=24 per user decision
- Auto-created games use schedule.createdBy as game creator (no system user needed)
- Idempotency check queries by location/format/category then filters by date range in JS

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed idempotency test data missing date field**
- **Found during:** Task 2 (scheduler tests GREEN phase)
- **Issue:** Mock DB response for idempotency check lacked date field, causing JS date filter to not match
- **Fix:** Added full game object with date in mock response
- **Files modified:** backend/src/__tests__/scheduler.test.ts
- **Verification:** All 7 scheduler tests pass
- **Committed in:** 943da1b (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug in test data)
**Impact on plan:** Minor test data fix. No scope creep.

## Issues Encountered
None - plan executed as written. The app.ts file uses server.ts (not index.ts) as entry point, so startScheduler was added to server.ts instead of index.ts as the plan suggested.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Schedule CRUD and auto-game creation ready for frontend admin panel integration
- users.tier and gamePlayers.team columns ready for plan 02 (team generation)
- All 108 backend tests passing

---
*Phase: 04-automation-and-team-generation*
*Completed: 2026-03-22*
