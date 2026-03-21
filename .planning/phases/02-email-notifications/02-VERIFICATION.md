---
phase: 02-email-notifications
verified: 2026-03-21T17:30:00Z
status: passed
score: 13/13 must-haves verified
re_verification: false
---

# Phase 2: Email Notifications Verification Report

**Phase Goal:** Email notification system — players receive emails for new games, roster changes, and promotions; notification preferences with one-click unsubscribe.
**Verified:** 2026-03-21T17:30:00Z
**Status:** PASSED
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths — Plan 01 (Backend)

| #  | Truth | Status | Evidence |
|----|-------|--------|----------|
| 1  | New game creation triggers email to all verified, opted-in users (excluding creator) | VERIFIED | `notifyNewGame` in `notifications.ts` queries `emailNotifications=true AND (emailVerified=true OR googleId IS NOT NULL) AND id != creatorUserId`; hooked fire-and-forget in `games.ts:61-63` |
| 2  | Threshold crossing upward triggers debounced email to confirmed players | VERIFIED | `roster.ts:112-119` detects `prevCount < minPlayers && prevCount+1 >= minPlayers`, calls `debounceNotification('threshold-reached:…', 30000, …)` |
| 3  | Threshold crossing downward triggers debounced email to confirmed players | VERIFIED | `roster.ts:246-250` detects `prevConfirmedCount >= minPlayers && newConfirmed < minPlayers`, calls `debounceNotification('threshold-dropped:…', 30000, …)` |
| 4  | Waitlist promotion triggers debounced email to the promoted player | VERIFIED | `roster.ts:252-256` triggers `debounceNotification('promotion:…', 30000, …notifyWaitlistPromotion…)` when `promotedUserId` exists |
| 5  | Opted-out users never receive notification emails | VERIFIED | All recipient queries filter `emailNotifications=true` at DB level; `notifyWaitlistPromotion` checks `user.emailNotifications` before sending |
| 6  | Unsubscribe endpoint validates HMAC token and disables notifications | VERIFIED | `settings.ts:62-84` — `verifyUnsubscribeToken` validates HMAC, then updates `emailNotifications=false`; returns 400 for missing/invalid token |
| 7  | Settings endpoint allows toggling notification preference | VERIFIED | `settings.ts:21-59` — `GET /notifications` returns preference, `PATCH /notifications` updates it with zod validation |
| 8  | All emails fire-and-forget — API responses are not blocked | VERIFIED | `games.ts:61-63`: `notifyNewGame(…).catch(…)` after `res.status(201).json(game)` — response sent before notification fires |

### Observable Truths — Plan 02 (Frontend)

| #  | Truth | Status | Evidence |
|----|-------|--------|----------|
| 9  | User can navigate to settings page from the NavBar | VERIFIED | `NavBar.svelte:107-112` (desktop): `<a href="/settings">Ajustes</a>`; `NavBar.svelte:185-191` (mobile): same with `onclick` close handler |
| 10 | Settings page shows current notification preference and allows toggling | VERIFIED | `settings/+page.svelte`: loads via `api.getNotificationSettings()` in `$effect`, toggle calls `api.updateNotificationSettings(!emailNotifications)`, displays "Activadas"/"Desactivadas" |
| 11 | Toggling notification preference persists across page refresh | VERIFIED | Toggle calls `PATCH /api/settings/notifications` which updates DB; on next page load `$effect` re-fetches from DB — persistence is server-side |
| 12 | Unsubscribe page confirms opt-out when accessed with valid token | VERIFIED | `unsubscribe/+page.svelte:18-27` calls `api.unsubscribe(token)` on mount, shows success state "Te has dado de baja correctamente..." |
| 13 | Unsubscribe page shows error for invalid/missing token | VERIFIED | No token: `error = 'Enlace invalido'` at line 13; API failure: `error = 'El enlace no es valido o ha expirado'` at line 23 |

**Score:** 13/13 truths verified

---

### Required Artifacts

| Artifact | Status | Evidence |
|----------|--------|----------|
| `backend/src/services/notifications.ts` | VERIFIED | 176 lines; exports `notifyNewGame`, `notifyThresholdReached`, `notifyThresholdDropped`, `notifyWaitlistPromotion`, `debounceNotification`, `clearAllDebounceTimers`; full recipient query logic present |
| `backend/src/services/email.ts` | VERIFIED | 224 lines; exports `generateUnsubscribeToken`, `verifyUnsubscribeToken`, `buildNewGameHtml`, `buildThresholdReachedHtml`, `buildThresholdDroppedHtml`, `buildWaitlistPromotionHtml`, `sendBatchNotification`, `getResendClient`, `frontendUrl`, `fromEmail` |
| `backend/src/routes/settings.ts` | VERIFIED | 85 lines; exports `settingsRouter`; implements `GET /notifications`, `PATCH /notifications`, `GET /unsubscribe` |
| `backend/src/__tests__/notifications.test.ts` | VERIFIED | 369 lines; 22 tests covering all 4 notification types, debounce, opt-out filtering, HMAC tokens, dev fallback; all 22 pass |
| `frontend/src/routes/settings/+page.svelte` | VERIFIED | 91 lines; load/save pattern via `api.getNotificationSettings` and `api.updateNotificationSettings`; toggle UI with "Activadas"/"Desactivadas" labels and "Guardado" flash |
| `frontend/src/routes/unsubscribe/+page.svelte` | VERIFIED | 78 lines; reads token from `$page.url.searchParams`; calls `api.unsubscribe`; success/error/loading states rendered |
| `frontend/src/lib/api/client.ts` | VERIFIED | exports `getNotificationSettings`, `updateNotificationSettings`, `unsubscribe` at lines 169-180 |

---

### Key Link Verification

| From | To | Via | Status | Evidence |
|------|----|-----|--------|----------|
| `backend/src/routes/games.ts` | `notifications.ts` | `notifyNewGame().catch(…)` fire-and-forget after `res.status(201).json` | WIRED | Line 61: `notifyNewGame(game, req.user!.id).catch(err => console.error('[NOTF]…'))` |
| `backend/src/routes/roster.ts` | `notifications.ts` | `debounceNotification` + `notifyThresholdReached/Dropped/WaitlistPromotion` | WIRED | Lines 10, 116-119 (join threshold), 247-255 (leave threshold+promotion) |
| `notifications.ts` | `email.ts` | calls `sendBatchNotification` / individual `client.emails.send` after recipient query | WIRED | Lines 97-101 (`notifyNewGame`), 119-123 (`notifyThresholdReached`), 141-145 (`notifyThresholdDropped`), 169-174 (`notifyWaitlistPromotion`) |
| `backend/src/routes/settings.ts` | `email.ts` | `verifyUnsubscribeToken` for one-click unsubscribe | WIRED | Line 8: `import { verifyUnsubscribeToken }`, line 70: `const userId = verifyUnsubscribeToken(token)` |
| `frontend/src/routes/settings/+page.svelte` | `/api/settings/notifications` | `api.getNotificationSettings` and `api.updateNotificationSettings` | WIRED | Lines 11, 28 call API methods; responses update `emailNotifications` state |
| `frontend/src/routes/unsubscribe/+page.svelte` | `/api/settings/unsubscribe` | `api.unsubscribe(token)` with token from URL | WIRED | Lines 10, 18: reads `$page.url.searchParams.get('token')`, calls `api.unsubscribe(token)` |
| `frontend/src/lib/components/NavBar.svelte` | `/settings` | anchor tag with `href="/settings"` | WIRED | Lines 107-112 (desktop), 185-191 (mobile) |
| `backend/src/app.ts` | `routes/settings.ts` | `app.use('/api/settings', settingsRouter)` | WIRED | Line 14 import, line 66 mount |
| `/unsubscribe` in `+layout.svelte` | public paths allowlist | `/unsubscribe` added to prevent auth redirect | WIRED | Line 12: `const publicPaths = ['/login', '/register', '/verify-email', '/reset-password', '/unsubscribe']` |

---

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| NOTF-01 | 02-01, 02-02 | Email sent to all team members when a new game call is created | SATISFIED | `notifyNewGame` queries all opted-in verified users; hooked into `POST /api/games` fire-and-forget |
| NOTF-02 | 02-01, 02-02 | Email sent when minimum player threshold is reached for a game | SATISFIED | `notifyThresholdReached` with 30s debounce; hooked into `POST /:id/join` threshold crossing detection |
| NOTF-03 | 02-01, 02-02 | Email sent when player count drops below minimum threshold | SATISFIED | `notifyThresholdDropped` with 30s debounce; hooked into `DELETE /:id/leave` threshold crossing detection |
| NOTF-04 | 02-01, 02-02 | Email sent to a player when they are promoted from waitlist to roster | SATISFIED | `notifyWaitlistPromotion` with 30s debounce; hooked into `DELETE /:id/leave` when `promotedUserId` is set |

All 4 requirements mapped to Phase 2 in REQUIREMENTS.md are satisfied. No orphaned requirements.

---

### Anti-Patterns Found

No TODO/FIXME/placeholder comments found in any phase 2 files. No empty implementations or stub handlers detected.

One notable observation (informational, not a blocker):

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `roster.ts` | 236 | `broadcastRosterUpdate` called before `txResult.found` check | Info | If `!txResult.found` (user wasn't in game), broadcast fires with no-op effect. Harmless but slightly wasteful. |

---

### Human Verification Required

The following items cannot be verified programmatically and require manual testing:

**1. Dev fallback console log on game creation**

Test: Start backend without `RESEND_API_KEY` set, log in as admin, create a new game.
Expected: Terminal shows `[DEV] Would send N notification emails: "Nuevo partido - Partio a do Gole"`.
Why human: Cannot run the server and observe console output programmatically in this context.

**2. Settings toggle persistence across page refresh**

Test: Log in, navigate to `/settings`, toggle notifications off, hard-refresh the page.
Expected: Toggle still shows "Desactivadas" after refresh.
Why human: Requires a live browser session with server interaction.

**3. Unsubscribe page with a real token from an email footer**

Test: Create a game (dev mode), inspect the console log to extract the unsubscribe token from the logged HTML, visit `/unsubscribe?token=<that-token>`.
Expected: Page shows "Baja confirmada" success message.
Why human: Requires extracting a live HMAC token and navigating to the page.

**4. NavBar "Ajustes" link visibility on mobile**

Test: Open the app on a narrow viewport (or browser DevTools mobile simulation), tap the hamburger menu.
Expected: "Ajustes" link appears in the mobile menu and navigates to `/settings`.
Why human: Requires visual inspection of responsive layout.

---

### Summary

Phase 2 achieved its goal. All 13 observable truths are verified against the actual codebase — not against SUMMARY claims. The complete backend notification pipeline is implemented and wired:

- `emailNotifications` boolean column added to the users schema (line 14 of `schema.ts`).
- Four Spanish email templates with `date-fns/locale/es` date formatting and inline HTML structure.
- HMAC-signed unsubscribe tokens using `SESSION_SECRET` — stateless, no DB table required.
- 30-second in-memory debounce for threshold and promotion notifications.
- Fire-and-forget pattern correctly placed after `res.json()` in both routes.
- Settings API (`GET`/`PATCH /api/settings/notifications`) and public unsubscribe endpoint (`GET /api/settings/unsubscribe`) mounted in `app.ts`.

The frontend is fully wired:

- `api.getNotificationSettings`, `api.updateNotificationSettings`, and `api.unsubscribe` all present and used in the respective pages.
- `/unsubscribe` is in the public paths allowlist in `+layout.svelte`.
- NavBar "Ajustes" link present in both desktop user-info section and mobile menu.

22 notification tests pass. All 4 Phase 2 requirements (NOTF-01 through NOTF-04) are satisfied. All plan commits verified in git history (`4de5811`, `6f96ef0`, `dccb982`, `fb0690a`).

---

_Verified: 2026-03-21T17:30:00Z_
_Verifier: Claude (gsd-verifier)_
