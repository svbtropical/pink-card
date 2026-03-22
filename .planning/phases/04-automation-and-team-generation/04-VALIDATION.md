---
phase: 4
slug: automation-and-team-generation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-22
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.1.9 |
| **Config file** | `backend/vitest.config.ts` |
| **Quick run command** | `cd backend && npx vitest run --reporter=verbose` |
| **Full suite command** | `cd backend && npx vitest run` |
| **Estimated runtime** | ~15 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd backend && npx vitest run --reporter=verbose`
- **After every plan wave:** Run `cd backend && npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | GAME-07 | unit | `cd backend && npx vitest run src/__tests__/schedule.test.ts -x` | ❌ W0 | ⬜ pending |
| 04-01-02 | 01 | 1 | GAME-08 | unit | `cd backend && npx vitest run src/__tests__/scheduler.test.ts -x` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | TEAM-01 | unit | `cd backend && npx vitest run src/__tests__/teams.test.ts -x` | ❌ W0 | ⬜ pending |
| 04-02-02 | 02 | 1 | TEAM-02 | unit | `cd backend && npx vitest run src/__tests__/tiers.test.ts -x` | ❌ W0 | ⬜ pending |
| 04-02-03 | 02 | 1 | TEAM-03 | unit | `cd backend && npx vitest run src/__tests__/teams.test.ts -x` | ❌ W0 | ⬜ pending |
| 04-02-04 | 02 | 1 | TEAM-04 | unit | `cd backend && npx vitest run src/__tests__/tiers.test.ts -x` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/schedule.test.ts` — stubs for GAME-07 (schedule CRUD)
- [ ] `src/__tests__/scheduler.test.ts` — stubs for GAME-08 (auto-creation logic)
- [ ] `src/__tests__/teams.test.ts` — stubs for TEAM-01, TEAM-03 (generation algorithms + endpoints)
- [ ] `src/__tests__/tiers.test.ts` — stubs for TEAM-02, TEAM-04 (tier management + security filtering)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Admin schedule panel renders at top of games page | GAME-07 | UI layout verification | 1. Login as admin 2. Navigate to games page 3. Verify schedule card visible at top |
| Team columns display correctly (Equipo A / Equipo B) | TEAM-01 | Visual layout | 1. Generate teams for a game 2. Verify two-column display |
| Star rating tier selector works | TEAM-02 | Interactive UI element | 1. Navigate to admin tier page 2. Verify star selectors respond to clicks |
| Tier data invisible in browser DevTools for non-admin | TEAM-04 | Security audit | 1. Login as non-admin 2. Open Network tab 3. Load game detail 4. Verify no tier field in responses |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
