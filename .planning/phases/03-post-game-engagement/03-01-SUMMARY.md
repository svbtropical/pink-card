---
phase: 03-post-game-engagement
plan: 01
subsystem: api
tags: [drizzle, sqlite, express, zod, vitest, stats, rankings, mvp, seasons]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: "Express app, Drizzle schema, auth middleware, games/gamePlayers tables"
provides:
  - "playerGoals, mvpVotes, seasons, scoreChangeHistory tables"
  - "Stats API: score entry, goals upsert, MVP voting, game stats query"
  - "Rankings API: leaderboards with season filtering"
  - "Season CRUD with auto-close of previous active season"
affects: [03-post-game-engagement]

# Tech tracking
tech-stack:
  added: []
  patterns: [auto-transition-game-status, upsert-on-conflict, subquery-mvp-tally, audit-trail-change-history]

key-files:
  created:
    - backend/src/db/schema.ts (4 new tables added)
    - backend/src/routes/stats.ts
    - backend/src/routes/rankings.ts
    - backend/src/__tests__/stats.test.ts
    - backend/src/__tests__/rankings.test.ts
    - backend/src/__tests__/schema.test.ts
  modified:
    - backend/src/app.ts

key-decisions:
  - "Auto-transition game status on API access when date is past and status is upcoming"
  - "MVP winners computed from votes at query time (no denormalization)"
  - "Most MVPs leaderboard uses SQL subquery to find per-game winners then counts across games"
  - "Goals upsert via INSERT ON CONFLICT DO UPDATE for idempotent self-reporting"
  - "Score change history inserts only when score already existed (not on first entry)"

patterns-established:
  - "Auto-transition pattern: endpoints auto-complete past-dated games on access"
  - "Audit trail pattern: scoreChangeHistory logs field changes with old/new values"
  - "Upsert pattern: ON CONFLICT DO UPDATE for idempotent writes"
  - "MVP tally pattern: GROUP BY voteeId with HAVING max count subquery for ties"

requirements-completed: [STAT-01, STAT-02, STAT-03, STAT-04, STAT-05, STAT-06]

# Metrics
duration: 6min
completed: 2026-03-21
---

# Phase 3 Plan 1: Backend Schema, Stats API, and Rankings API Summary

**4 new DB tables, 9 API endpoints for score entry, goal reporting, MVP voting, and leaderboards with season filtering**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-21T17:19:07Z
- **Completed:** 2026-03-21T17:25:24Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments
- 4 new database tables (playerGoals, mvpVotes, seasons, scoreChangeHistory) with correct constraints and indexes
- Stats API with score entry (auto-result computation), goals upsert, MVP voting (self-vote/duplicate guards), and full game stats query with MVP tally supporting ties
- Rankings API with three leaderboard categories (gamesPlayed, topScorers, mostMvps), season filtering, and season CRUD with auto-close
- 20 new tests (4 schema + 10 stats + 6 rankings) -- full suite of 92 tests passing

## Task Commits

Each task was committed atomically:

1. **Task 1: Database schema** - `b7513f7` (feat) -- 4 new tables with TDD
2. **Task 2: Stats router** - `dbfc251` (feat) -- 6 endpoints with 10 tests
3. **Task 3: Rankings router** - `820aab9` (feat) -- 3 endpoints with 6 tests

## Files Created/Modified
- `backend/src/db/schema.ts` - Added playerGoals, mvpVotes, seasons, scoreChangeHistory tables
- `backend/src/routes/stats.ts` - Score entry, goals, MVP voting, game stats endpoints
- `backend/src/routes/rankings.ts` - Leaderboard queries and season management endpoints
- `backend/src/app.ts` - Mounted statsRouter and rankingsRouter
- `backend/src/__tests__/schema.test.ts` - Schema export validation tests
- `backend/src/__tests__/stats.test.ts` - Stats endpoint tests (score, goals, MVP, history)
- `backend/src/__tests__/rankings.test.ts` - Rankings and seasons endpoint tests

## Decisions Made
- Auto-transition game status on API access when date is past -- avoids cron jobs
- MVP winners computed at query time from votes -- no denormalization for ~15-20 players
- Most MVPs leaderboard uses SQL subquery (per-game vote winners then count across games)
- Goals upsert via INSERT ON CONFLICT DO UPDATE for idempotent self-reporting
- Score change history only logged when score was previously set (not on first entry)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed mock response alignment for auto-transition test**
- **Found during:** Task 2 (stats router tests)
- **Issue:** Auto-transition consuming a DB response slot caused the mock response array to be misaligned, returning undefined for score fields
- **Fix:** Added complete game fields to the auto-transition mock response
- **Files modified:** backend/src/__tests__/stats.test.ts
- **Verification:** All 10 stats tests pass
- **Committed in:** dbfc251 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Minor test data alignment fix. No scope creep.

## Issues Encountered
None beyond the test mock alignment fix documented above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Backend schema and API complete for all 6 STAT requirements
- Ready for Plan 02 (post-game detail frontend) and Plan 03 (rankings frontend)
- All 92 backend tests passing

## Self-Check: PASSED

All 7 files verified present. All 3 task commits verified in git log.

---
*Phase: 03-post-game-engagement*
*Completed: 2026-03-21*
