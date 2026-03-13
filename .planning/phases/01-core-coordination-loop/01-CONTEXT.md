# Phase 1: Core Coordination Loop - Context

**Gathered:** 2026-03-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Dual authentication (Google OAuth2 + email/password with verification and password reset), game management (create, edit, cancel, view upcoming and past), and roster operations (join, leave, cap enforcement, waitlist with auto-promotion, minimum player threshold, ball-bringing flag). This is the full loop from signup to "I'm playing Thursday."

</domain>

<decisions>
## Implementation Decisions

### Game Call Display
- Card-based layout for upcoming games
- Each card shows: date, time, location, format (5v5/7v7/11v11), category (training/match), roster count with progress bar + status text toward minimum threshold, ball-bringing indicator ("x2"), and first 3-4 confirmed player avatars
- Progress bar fills toward minimum player count, with text like "Min reached" or "Need 2 more"
- Tapping a card navigates to a dedicated game detail page (not expand-in-place)

### Roster Interaction
- Single toggle button: "Join Game" becomes "Leave Game" after joining; shows "Join Waitlist" when roster is full
- Game detail page shows two sections: Confirmed roster (numbered slots with avatars, names, ball icon) and Waitlist (queue position)
- When a waitlisted player is auto-promoted, they see an in-app toast/banner notification + their status visually updates
- Roster changes update in real-time via WebSocket/SSE — no manual refresh needed

### Auth & Onboarding
- Login page: prominent "Sign in with Google" button at top, divider ("or"), then email/password form below
- Players join via admin-generated invite link (shareable in WhatsApp) — link leads to signup page, account auto-joins team
- First user to sign up automatically becomes admin; can promote 1-2 others
- Email signup: blocked until verified — "Check your email" screen with resend option, no grace period

### Game History
- Reverse-chronological list of past games (newest first)
- Tabs on main games page: "Upcoming" (default) / "History"
- Past game detail shows: date, format, location, full attendance list — kept minimal for Phase 1
- Training sessions get FULL score/result/stats treatment — trainings are internal scrimmages between the group, not just practice. Both training and match categories show W/D/L and score.

### Training vs Match Distinction
- "Training" = internal scrimmage between the group (the majority of games)
- "Match" = against an external opponent
- Both get full score, result, and stats tracking — the distinction is organizational, not functional
- The goal is to make stats/competition addictive so people show up more

### Claude's Discretion
- Loading skeleton design for game cards
- Exact spacing, typography, and color palette
- Error state handling (network errors, failed joins)
- WebSocket/SSE implementation choice
- Password reset flow UI details
- Admin panel layout for game creation/editing

</decisions>

<specifics>
## Specific Ideas

- "Most of our games are trainings, but the trainings are just matches between us. Treat them as if they were games with the scores, stats and everything. The idea is that this can be addictive for people so they come to play more."
- Invite link shared via WhatsApp — the existing coordination channel for the group
- Roster progress bar should clearly communicate "enough players" vs "need more" at a glance

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- None — greenfield project, no existing codebase

### Established Patterns
- Stack defined in PROJECT.md: Svelte 5 (frontend), Express.js (backend), PostgreSQL (database)
- Google OAuth2 + email/password dual auth decided at project level

### Integration Points
- No existing code to integrate with
- Open questions from STATE.md to resolve during planning: deployment target, ORM choice (Drizzle vs raw pg), email service for verification

</code_context>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 01-core-coordination-loop*
*Context gathered: 2026-03-13*
