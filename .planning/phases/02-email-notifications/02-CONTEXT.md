# Phase 2: Email Notifications - Context

**Gathered:** 2026-03-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Transactional emails that pull players back to the app when games are created, thresholds change, or they get promoted from waitlist. Four notification types: new game (NOTF-01), threshold reached (NOTF-02), threshold dropped (NOTF-03), waitlist promotion (NOTF-04). Includes a simple global unsubscribe mechanism and minimal settings page.

</domain>

<decisions>
## Implementation Decisions

### Email content & language
- All emails written in Spanish (the team communicates in Spanish; app name is a Southern Spanish accent joke)
- Simple HTML format — heading, short text, CTA button — matching existing auth email pattern
- Casual/friendly tone appropriate for a group of friends
- Each email includes key game details inline: date, time, location, format (e.g., "5v5 entrenamiento")
- Each email includes a direct CTA link to the specific game page (e.g., /games/42)

### Trigger timing & async behavior
- New game created (NOTF-01): fires immediately when admin creates the game
- Threshold reached/dropped (NOTF-02, NOTF-03): debounce with 30-60s window to avoid duplicate emails during rapid roster changes
- Waitlist promotion (NOTF-04): same debounce window as threshold emails
- All emails sent fire-and-forget (async) — API response returns immediately, email dispatched in background, failures logged but don't block user actions

### Recipient targeting
- NOTF-01 (new game): all verified users (includes Google OAuth users whose email is verified by Google) — excluding the admin who created the game
- NOTF-02/NOTF-03 (threshold): all confirmed players for that game — excluding the player whose action triggered the threshold crossing
- NOTF-04 (waitlist promotion): the specific player who was promoted
- Google OAuth users receive notifications using their Google email address

### Unsubscribe & preferences
- Simple global opt-out (all-or-nothing) in v1 — per-type preferences deferred to v2 (NOTF-06)
- One-click unsubscribe link in every email footer using a signed token (no login required)
- Minimal user settings/profile page with a notification toggle (on/off)
- Re-subscribable — user can turn notifications back on from settings page

### Claude's Discretion
- Exact debounce implementation approach (in-memory timer, setTimeout, etc.)
- Email HTML template structure and styling details
- Signed token implementation for unsubscribe links
- Settings page layout and navigation integration
- Error logging strategy for failed email sends

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `backend/src/services/email.ts`: Resend client with dev console.log fallback — extend with notification functions
- `backend/src/services/sse.ts`: EventEmitter pattern (`gameEventEmitter`) — can hook notification triggers alongside SSE broadcasts
- `backend/src/services/tokens.ts`: Token generation — reusable for signed unsubscribe tokens
- `backend/src/middleware/auth.ts`: `isAuthenticated`, `isVerified` middleware — use for settings page API

### Established Patterns
- Resend as email provider with `RESEND_API_KEY` env var and `FROM_EMAIL` config
- Dev fallback: console.log when no API key set (notifications should follow same pattern)
- Fire-and-forget pattern: SSE broadcasts happen after transaction commits without awaiting
- Zod validation for request bodies
- Drizzle ORM with SQLite for all DB operations

### Integration Points
- `roster.ts` join/leave handlers: hook notification triggers after `broadcastRosterUpdate` calls
- `games.ts` create handler: hook new game notification after successful creation
- `roster.ts` waitlist auto-promotion logic (in leave handler): hook promotion notification
- `db/schema.ts`: needs `emailNotifications` boolean column on users table for opt-out
- Frontend nav: settings page link in existing NavBar component

</code_context>

<specifics>
## Specific Ideas

- App name is "Partio a do Gole" — a playful joke with Southern Spanish accent
- Emails should feel like a friend pinging the group, not a corporate notification
- Game details in email let players decide without needing to open the app

</specifics>

<deferred>
## Deferred Ideas

- Per-notification-type preferences (toggle each type individually) — v2 NOTF-06
- Web push notifications via service workers — v2 NOTF-05
- Email for game cancellation/edit — not in current requirements

</deferred>

---

*Phase: 02-email-notifications*
*Context gathered: 2026-03-20*
