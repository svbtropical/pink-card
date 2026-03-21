---
phase: 3
slug: post-game-engagement
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-21
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (existing) |
| **Config file** | `backend/vitest.config.ts` |
| **Quick run command** | `cd backend && npx vitest run --reporter=verbose` |
| **Full suite command** | `cd backend && npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd backend && npx vitest run --reporter=verbose`
- **After every plan wave:** Run `cd backend && npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 03-01-01 | 01 | 1 | STAT-01 | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "goals"` | ❌ W0 | ⬜ pending |
| 03-01-02 | 01 | 1 | STAT-02 | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "score"` | ❌ W0 | ⬜ pending |
| 03-01-03 | 01 | 1 | STAT-03 | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "mvp"` | ❌ W0 | ⬜ pending |
| 03-01-04 | 01 | 1 | STAT-04 | unit | `cd backend && npx vitest run src/__tests__/stats.test.ts -t "tally"` | ❌ W0 | ⬜ pending |
| 03-02-01 | 02 | 2 | STAT-05 | unit | `cd backend && npx vitest run src/__tests__/rankings.test.ts -t "cumulative"` | ❌ W0 | ⬜ pending |
| 03-02-02 | 02 | 2 | STAT-06 | unit | `cd backend && npx vitest run src/__tests__/rankings.test.ts -t "leaderboard"` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/src/__tests__/stats.test.ts` — stubs for STAT-01 through STAT-04
- [ ] `backend/src/__tests__/rankings.test.ts` — stubs for STAT-05, STAT-06
- [ ] No new framework install needed — vitest + supertest already configured

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Cannot vote for self (UI disabled) | STAT-03 | Frontend interaction | Open game detail as attendee, verify own name is not selectable in MVP vote |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
