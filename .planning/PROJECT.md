# Partio a do Gole

## What This Is

A team management platform for an amateur futsal group that plays twice a week. Players log in via Google, join game calls with a capped roster and waiting list, track stats (goals, results, MVP votes), and view cumulative rankings. Admins can automate recurring training schedules and manage the team.

## Core Value

Players can quickly see upcoming games, join them, and know whether there are enough people to play — removing the coordination overhead of organizing pickup futsal.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] OAuth2 login with Google
- [ ] Game call creation (time, place, game type, max players)
- [ ] Game types: 5v5, 7v7, 11v11 — training or match
- [ ] Player join/leave with roster cap (max 12) and waiting list
- [ ] Minimum player threshold based on format (10 for 5v5, 14 for 7v7, 22 for 11v11)
- [ ] Email notification when minimum player count is reached
- [ ] Email notification when player count drops below minimum
- [ ] Automated recurring training schedule (admin sets day/time, call auto-created day before in the morning)
- [ ] Ball-bringing flag per player per game
- [ ] Post-game stats: players self-report goals, result logged
- [ ] MVP vote: all attendees vote, cumulative tracking
- [ ] Cumulative player stats: games played, goals, victories, MVP awards
- [ ] Rankings: most committed (games played), top scorer, most MVPs
- [ ] Random team generator
- [ ] Balanced team generator (admin-only tiers, hidden from players)
- [ ] Multi-admin support (2-3 organizers)

### Out of Scope

- Opponent team tracking — only our own result matters for now
- Mobile app — web-first
- Real-time chat — use existing group chats (WhatsApp, etc.)
- Payment/fee tracking — not needed

## Context

- The team is a group of friends playing futsal for fun, not a formal league
- Coordination currently happens informally (likely WhatsApp/group chat) — this replaces the "who's coming?" overhead
- The "offensive tiers" concern means balanced team tiers must be strictly admin-only; players should never see their tier or anyone else's
- Players self-report their goals after a game; all attendees can vote for best player
- Matches against other teams only track our side's goals and win/loss/draw result

## Constraints

- **Tech stack**: Svelte 5 (frontend), Express.js (backend), PostgreSQL (database)
- **Auth**: Google OAuth2 — every user logs in with their Google account
- **Email**: Transactional email service needed for notifications (e.g., Resend, SendGrid)
- **Roster cap**: Hard limit of 12 per game call, overflow goes to waiting list with auto-promotion if someone leaves

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Google OAuth2 only (no email/password) | Everyone has Google, simplifies onboarding for a friend group | — Pending |
| Admin-only tiers for balanced teams | Visible tiers could feel offensive in a casual friend group | — Pending |
| Players self-report goals | No single person bottleneck for entering stats | — Pending |
| PostgreSQL | Structured relational data (stats, rankings, game records) fits well | — Pending |
| Min players = 2x per side | Threshold adapts to game format automatically | — Pending |

---
*Last updated: 2026-03-13 after initialization*
