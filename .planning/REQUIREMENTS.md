# Requirements: Partio a do Gole

**Defined:** 2026-03-13
**Core Value:** Players can quickly see upcoming games, join them, and know whether there are enough people to play

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication

- [x] **AUTH-01**: User can log in with Google OAuth2
- [x] **AUTH-02**: User can create an account with email and password
- [x] **AUTH-03**: User receives email verification after signup
- [x] **AUTH-04**: User can reset password via email link
- [x] **AUTH-05**: User profile (name, avatar) is pulled from Google on OAuth login
- [x] **AUTH-06**: User can set a display name when signing up with email
- [x] **AUTH-07**: User session persists across browser refresh
- [x] **AUTH-08**: Admin role exists with ability to create/manage games and assign tiers
- [x] **AUTH-09**: Multiple admins (2-3) can be designated for the team

### Game Management

- [x] **GAME-01**: Admin can create a game call with date, time, location, and max players
- [x] **GAME-02**: Game call specifies game type: 5v5, 7v7, or 11v11
- [x] **GAME-03**: Game call specifies category: training or match
- [x] **GAME-04**: Admin can edit or cancel a game call
- [x] **GAME-05**: Players can view upcoming game calls
- [x] **GAME-06**: Players can view past games with results and attendance (game history)
- [x] **GAME-07**: Admin can configure recurring training schedule (day, time, location, format)
- [x] **GAME-08**: Recurring schedule auto-creates game calls the day before in the morning

### Roster

- [x] **ROST-01**: Player can join an upcoming game call
- [x] **ROST-02**: Player can leave a game call they joined
- [x] **ROST-03**: Roster enforces max player cap (default 12, configurable per game)
- [x] **ROST-04**: Players beyond the cap are placed on a waiting list
- [x] **ROST-05**: When a rostered player leaves, the first waitlisted player is auto-promoted
- [x] **ROST-06**: Minimum player threshold is enforced based on format (5v5=10, 7v7=14, 11v11=22)
- [x] **ROST-07**: Players can see who is confirmed, who is waitlisted, and the current count
- [x] **ROST-08**: Player can flag that they are bringing a ball to the game

### Notifications

- [x] **NOTF-01**: Email sent to all team members when a new game call is created
- [x] **NOTF-02**: Email sent when minimum player threshold is reached for a game
- [x] **NOTF-03**: Email sent when player count drops below minimum threshold
- [x] **NOTF-04**: Email sent to a player when they are promoted from waitlist to roster

### Stats & Engagement

- [x] **STAT-01**: After a game, players can self-report their goals scored
- [x] **STAT-02**: Game result (win/draw/loss) is recorded
- [x] **STAT-03**: All attendees can vote for best player (MVP) of the game (cannot vote for self)
- [x] **STAT-04**: MVP votes are tallied and the winner is stored per game
- [x] **STAT-05**: Cumulative stats tracked per player: games played, goals scored, victories, MVP awards
- [x] **STAT-06**: Ranking leaderboards: most games played, top scorer, most MVPs

### Team Generation

- [x] **TEAM-01**: Admin can randomly generate two teams from confirmed roster
- [x] **TEAM-02**: Admin can assign skill tiers to players (hidden from non-admins)
- [x] **TEAM-03**: Admin can generate balanced teams using hidden tier data
- [x] **TEAM-04**: Tier information is never visible to non-admin players in any UI or API response

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Notifications

- **NOTF-05**: Web push notifications via service workers
- **NOTF-06**: Configurable notification preferences per user

### Social

- **SOCL-01**: Time-windowed rankings (monthly, seasonal, all-time)
- **SOCL-02**: PWA install prompt and offline support

## Out of Scope

| Feature | Reason |
|---------|--------|
| In-app chat | Group already uses WhatsApp; massive scope for zero incremental value |
| Payment/fee tracking | Splitwise/Venmo solve this better; ties app to money disputes |
| Mobile native app | Web-first with responsive design; PWA deferred to v2 |
| Opponent team tracking | Only our result matters; tracking opponents adds unnecessary complexity |
| Video/detailed analytics | No one in a casual group will log pass completion rates |
| Visible skill ratings/ELO | Offensive in a friend group; hidden admin-only tiers used instead |
| Tournament brackets | Used maybe twice a year; manual tracking is fine |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Complete |
| AUTH-02 | Phase 1 | Complete |
| AUTH-03 | Phase 1 | Complete |
| AUTH-04 | Phase 1 | Complete |
| AUTH-05 | Phase 1 | Complete |
| AUTH-06 | Phase 1 | Complete |
| AUTH-07 | Phase 1 | Complete |
| AUTH-08 | Phase 1 | Complete |
| AUTH-09 | Phase 1 | Complete |
| GAME-01 | Phase 1 | Complete |
| GAME-02 | Phase 1 | Complete |
| GAME-03 | Phase 1 | Complete |
| GAME-04 | Phase 1 | Complete |
| GAME-05 | Phase 1 | Complete |
| GAME-06 | Phase 1 | Complete |
| GAME-07 | Phase 4 | Complete |
| GAME-08 | Phase 4 | Complete |
| ROST-01 | Phase 1 | Complete |
| ROST-02 | Phase 1 | Complete |
| ROST-03 | Phase 1 | Complete |
| ROST-04 | Phase 1 | Complete |
| ROST-05 | Phase 1 | Complete |
| ROST-06 | Phase 1 | Complete |
| ROST-07 | Phase 1 | Complete |
| ROST-08 | Phase 1 | Complete |
| NOTF-01 | Phase 2 | Complete |
| NOTF-02 | Phase 2 | Complete |
| NOTF-03 | Phase 2 | Complete |
| NOTF-04 | Phase 2 | Complete |
| STAT-01 | Phase 3 | Complete |
| STAT-02 | Phase 3 | Complete |
| STAT-03 | Phase 3 | Complete |
| STAT-04 | Phase 3 | Complete |
| STAT-05 | Phase 3 | Complete |
| STAT-06 | Phase 3 | Complete |
| TEAM-01 | Phase 4 | Complete |
| TEAM-02 | Phase 4 | Complete |
| TEAM-03 | Phase 4 | Complete |
| TEAM-04 | Phase 4 | Complete |

**Coverage:**
- v1 requirements: 39 total
- Mapped to phases: 39
- Unmapped: 0

---
*Requirements defined: 2026-03-13*
*Last updated: 2026-03-13 after roadmap revision (AUTH expanded to 9 requirements)*
