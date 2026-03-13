# Requirements: Partio a do Gole

**Defined:** 2026-03-13
**Core Value:** Players can quickly see upcoming games, join them, and know whether there are enough people to play

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication

- [ ] **AUTH-01**: User can log in with Google OAuth2
- [ ] **AUTH-02**: User profile (name, avatar) is pulled from Google on login
- [ ] **AUTH-03**: User session persists across browser refresh
- [ ] **AUTH-04**: Admin role exists with ability to create/manage games and assign tiers
- [ ] **AUTH-05**: Multiple admins (2-3) can be designated for the team

### Game Management

- [ ] **GAME-01**: Admin can create a game call with date, time, location, and max players
- [ ] **GAME-02**: Game call specifies game type: 5v5, 7v7, or 11v11
- [ ] **GAME-03**: Game call specifies category: training or match
- [ ] **GAME-04**: Admin can edit or cancel a game call
- [ ] **GAME-05**: Players can view upcoming game calls
- [ ] **GAME-06**: Players can view past games with results and attendance (game history)
- [ ] **GAME-07**: Admin can configure recurring training schedule (day, time, location, format)
- [ ] **GAME-08**: Recurring schedule auto-creates game calls the day before in the morning

### Roster

- [ ] **ROST-01**: Player can join an upcoming game call
- [ ] **ROST-02**: Player can leave a game call they joined
- [ ] **ROST-03**: Roster enforces max player cap (default 12, configurable per game)
- [ ] **ROST-04**: Players beyond the cap are placed on a waiting list
- [ ] **ROST-05**: When a rostered player leaves, the first waitlisted player is auto-promoted
- [ ] **ROST-06**: Minimum player threshold is enforced based on format (5v5=10, 7v7=14, 11v11=22)
- [ ] **ROST-07**: Players can see who is confirmed, who is waitlisted, and the current count
- [ ] **ROST-08**: Player can flag that they are bringing a ball to the game

### Notifications

- [ ] **NOTF-01**: Email sent to all team members when a new game call is created
- [ ] **NOTF-02**: Email sent when minimum player threshold is reached for a game
- [ ] **NOTF-03**: Email sent when player count drops below minimum threshold
- [ ] **NOTF-04**: Email sent to a player when they are promoted from waitlist to roster

### Stats & Engagement

- [ ] **STAT-01**: After a game, players can self-report their goals scored
- [ ] **STAT-02**: Game result (win/draw/loss) is recorded
- [ ] **STAT-03**: All attendees can vote for best player (MVP) of the game (cannot vote for self)
- [ ] **STAT-04**: MVP votes are tallied and the winner is stored per game
- [ ] **STAT-05**: Cumulative stats tracked per player: games played, goals scored, victories, MVP awards
- [ ] **STAT-06**: Ranking leaderboards: most games played, top scorer, most MVPs

### Team Generation

- [ ] **TEAM-01**: Admin can randomly generate two teams from confirmed roster
- [ ] **TEAM-02**: Admin can assign skill tiers to players (hidden from non-admins)
- [ ] **TEAM-03**: Admin can generate balanced teams using hidden tier data
- [ ] **TEAM-04**: Tier information is never visible to non-admin players in any UI or API response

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
| (populated during roadmap creation) | | |

**Coverage:**
- v1 requirements: 27 total
- Mapped to phases: 0
- Unmapped: 27

---
*Requirements defined: 2026-03-13*
*Last updated: 2026-03-13 after initial definition*
