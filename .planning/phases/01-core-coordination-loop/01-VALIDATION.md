---
phase: 1
slug: core-coordination-loop
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-13
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.x (backend) + Vitest 2.x with @testing-library/svelte (frontend) |
| **Config file** | `backend/vitest.config.ts` and `frontend/vite.config.ts` (vitest config inline) |
| **Quick run command** | `cd backend && npx vitest run --reporter=verbose` |
| **Full suite command** | `cd backend && npx vitest run && cd ../frontend && npx vitest run` |
| **Estimated runtime** | ~15 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd backend && npx vitest run --reporter=verbose`
- **After every plan wave:** Run `cd backend && npx vitest run && cd ../frontend && npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 01-01-01 | 01 | 1 | AUTH-01 | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "google"` | ❌ W0 | ⬜ pending |
| 01-01-02 | 01 | 1 | AUTH-02 | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "register"` | ❌ W0 | ⬜ pending |
| 01-01-03 | 01 | 1 | AUTH-03 | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "verify"` | ❌ W0 | ⬜ pending |
| 01-01-04 | 01 | 1 | AUTH-04 | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "reset"` | ❌ W0 | ⬜ pending |
| 01-01-05 | 01 | 1 | AUTH-07 | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "session"` | ❌ W0 | ⬜ pending |
| 01-01-06 | 01 | 1 | AUTH-08 | unit | `cd backend && npx vitest run src/__tests__/middleware.test.ts -t "admin"` | ❌ W0 | ⬜ pending |
| 01-02-01 | 02 | 1 | GAME-01 | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "create"` | ❌ W0 | ⬜ pending |
| 01-02-02 | 02 | 1 | GAME-04 | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "edit"` | ❌ W0 | ⬜ pending |
| 01-02-03 | 02 | 1 | GAME-05 | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "upcoming"` | ❌ W0 | ⬜ pending |
| 01-03-01 | 03 | 1 | ROST-01 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "join"` | ❌ W0 | ⬜ pending |
| 01-03-02 | 03 | 1 | ROST-02 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "leave"` | ❌ W0 | ⬜ pending |
| 01-03-03 | 03 | 1 | ROST-03 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "cap"` | ❌ W0 | ⬜ pending |
| 01-03-04 | 03 | 1 | ROST-04 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "waitlist"` | ❌ W0 | ⬜ pending |
| 01-03-05 | 03 | 1 | ROST-05 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "promote"` | ❌ W0 | ⬜ pending |
| 01-03-06 | 03 | 1 | ROST-06 | unit | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "threshold"` | ❌ W0 | ⬜ pending |
| 01-03-07 | 03 | 1 | ROST-08 | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "ball"` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/vitest.config.ts` — Vitest config for backend
- [ ] `backend/src/__tests__/auth.test.ts` — AUTH requirement test stubs
- [ ] `backend/src/__tests__/games.test.ts` — GAME requirement test stubs
- [ ] `backend/src/__tests__/roster.test.ts` — ROST requirement test stubs
- [ ] `backend/src/__tests__/middleware.test.ts` — Auth guard unit test stubs
- [ ] `backend/src/__tests__/helpers/setup.ts` — Test DB setup/teardown helpers
- [ ] Framework install: `cd backend && npm install -D vitest` — if not in package.json
- [ ] Frontend test setup: `cd frontend && npm install -D vitest @testing-library/svelte`

*(Frontend component tests are secondary priority — backend integration tests cover the critical business logic for Phase 1)*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Google OAuth2 redirect flow | AUTH-01 | Requires real Google OAuth consent screen | 1. Click "Sign in with Google" 2. Complete Google auth 3. Verify redirect back with user profile |
| Email verification delivery | AUTH-03 | Requires real email delivery (Resend) | 1. Register with email 2. Check inbox for verification email 3. Click link, verify account unlocks |
| Password reset email | AUTH-04 | Requires real email delivery | 1. Click "Forgot password" 2. Check inbox 3. Click reset link, set new password |
| SSE real-time roster updates | ROST-07 | Requires two browser sessions | 1. Open game page in two browsers 2. Join in browser A 3. Verify roster updates in browser B |
| First-user-is-admin flow | AUTH-08 | Requires clean DB state | 1. Start with empty DB 2. First signup 3. Verify admin role granted |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
