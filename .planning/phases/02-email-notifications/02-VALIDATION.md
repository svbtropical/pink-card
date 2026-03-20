---
phase: 02
slug: email-notifications
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-20
---

# Phase 02 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 2.x |
| **Config file** | `backend/vitest.config.ts` |
| **Quick run command** | `cd backend && npx vitest run` |
| **Full suite command** | `cd backend && npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd backend && npx vitest run`
- **After every plan wave:** Run `cd backend && npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 02-01-01 | 01 | 0 | NOTF-01, NOTF-02, NOTF-03, NOTF-04 | unit stubs | `cd backend && npx vitest run src/__tests__/notifications.test.ts` | ❌ W0 | ⬜ pending |
| 02-01-02 | 01 | 1 | NOTF-01 | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "new game"` | ❌ W0 | ⬜ pending |
| 02-01-03 | 01 | 1 | NOTF-02 | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "threshold reached"` | ❌ W0 | ⬜ pending |
| 02-01-04 | 01 | 1 | NOTF-03 | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "threshold dropped"` | ❌ W0 | ⬜ pending |
| 02-01-05 | 01 | 1 | NOTF-04 | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "waitlist promotion"` | ❌ W0 | ⬜ pending |
| 02-02-01 | 02 | 1 | OPT-OUT | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "opt-out"` | ❌ W0 | ⬜ pending |
| 02-02-02 | 02 | 1 | UNSUB | unit | `cd backend && npx vitest run src/__tests__/notifications.test.ts -t "unsubscribe"` | ❌ W0 | ⬜ pending |
| 02-03-01 | 03 | 2 | SETTINGS-UI | manual-only | Visual check in browser | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `backend/src/__tests__/notifications.test.ts` — stubs for NOTF-01, NOTF-02, NOTF-03, NOTF-04, opt-out, unsubscribe, debounce, settings
- [ ] Mock pattern: follow existing `services.test.ts` approach (vi.mock db and resend modules)

*Existing Vitest infrastructure covers framework needs — no new framework install required.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Settings page renders toggle and saves preference | SETTINGS-UI | Visual UI check | 1. Navigate to /settings 2. Verify notification toggle displays 3. Toggle off/on 4. Refresh page and verify state persisted |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
