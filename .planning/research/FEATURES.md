# Feature Research

**Domain:** Amateur futsal/soccer team coordination and pickup game management
**Researched:** 2026-03-13
**Confidence:** MEDIUM (based on training data knowledge of TeamSnap, Spond, Heja, Plei, OpenSports, Ballerz; no live verification possible)

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| User authentication (Google OAuth2) | Users need accounts to track their data; Google is frictionless for a friend group | MEDIUM | OAuth2 flow, token refresh, session management. Already in PROJECT.md requirements. |
| Game call creation (date, time, location, format) | Core reason the app exists -- "when and where are we playing?" | LOW | CRUD with date/time, location string, game type enum (5v5/7v7/11v11), training vs match |
| Player RSVP (join/leave game) | Every team management app has this. Spond, TeamSnap, Heja all center on attendance. Without it, people stay on WhatsApp. | LOW | Simple join/leave toggle per user per game |
| Roster cap with waiting list | Standard in pickup game apps (OpenSports, Plei). Without a cap, games overflow or people show up to chaos. | MEDIUM | Cap enforcement, auto-promotion from waitlist on leave, race condition handling |
| Minimum player threshold | Players need to know "is this game happening?" -- the #1 question in pickup coordination | LOW | Derived from game type (5v5=10, 7v7=14, 11v11=22). Display as progress bar or count. |
| Attendance status visibility | Players must see who else is in/out. Every competitor shows this. Drives social motivation to join. | LOW | List of confirmed players, waitlisted players, and count |
| Email notifications (game created, threshold met/lost) | Users will not check the app unprompted. Push notifications or email are mandatory for engagement. | MEDIUM | Transactional email (Resend/SendGrid). At minimum: game created, threshold reached, threshold lost, promoted from waitlist. |
| Admin role (create/manage games, manage team) | Someone needs to organize. Multi-admin (2-3 organizers) is standard for casual groups. | LOW | Role-based access: admin vs player. Admin can CRUD games, manage roster. |
| Player profile (name, avatar from Google) | Users need identity. Google profile data (name, photo) is sufficient. | LOW | Pulled from OAuth2 profile. No custom profile editing needed initially. |
| Game history | Players want to see past games they attended. Standard in all competitors. | LOW | List of past games with date, result, attendance |

### Differentiators (Competitive Advantage)

Features that set the product apart from generic team management apps or WhatsApp coordination.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Post-game stats (goals, results) | Most casual team apps stop at attendance. Self-reported goals create engagement and friendly competition. TeamSnap has stats but targets organized leagues, not casual groups. | MEDIUM | Self-report flow after game ends. Need conflict resolution (what if two people claim same goal count?). Keep it simple: each player reports own goals, admin confirms result (W/D/L). |
| MVP voting | Unique social feature. Creates post-game engagement. Players vote for best performer among attendees. Builds a fun meta-game around the actual game. | MEDIUM | Each attendee votes once (cannot vote for self). Tally and store per-game winner. Cumulative tracking. |
| Cumulative rankings (games played, goals, MVPs) | Turns casual play into a persistent season narrative. "Who's the most committed?" "Who scores most?" Drives retention. Few casual-tier competitors do this well. | MEDIUM | Aggregate queries over game history. Leaderboard views: most games, top scorer, most MVPs. Consider time-windowed rankings (monthly, all-time). |
| Balanced team generator (hidden tiers) | Solves the "unfair teams" problem without the social awkwardness of visible skill ratings. Admin secretly assigns tiers, algorithm balances. Competitors like Plei do random-only. | HIGH | Admin-only tier assignment (hidden from players). Balancing algorithm that distributes tiers evenly across two teams. Must be absolutely invisible to non-admins -- no UI leaks. |
| Random team generator | Quick team split when balanced mode is not needed. Low effort, high convenience. | LOW | Random shuffle of confirmed players into two teams. Simple but frequently used. |
| Automated recurring schedule | Admin sets "every Tuesday at 8pm, every Thursday at 8pm" and game calls auto-create the day before. Removes the weekly admin chore. Spond has something similar but it is buried. | MEDIUM | Cron-like scheduler. Creates game call from template (time, location, format) at configured lead time. Admin can edit/cancel individual instances. |
| Ball-bringing flag | Unique to casual soccer/futsal. "Who's bringing the ball?" is a real coordination problem. No competitor addresses this. | LOW | Boolean per player per game. Display prominently. Optional: notify if no one flagged. |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems for this specific context.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| In-app real-time chat | "We need to discuss game details" | The group already has WhatsApp/Telegram. Building chat is massive scope (presence, history, push notifications, moderation). Users will not switch from their existing chat. | Link to existing WhatsApp group from the app. Keep the app focused on coordination, not communication. Already marked out of scope in PROJECT.md. |
| Payment/fee tracking | "We split field costs" | Payment features require financial compliance, complex reconciliation, and trust. Splitwise/Venmo already solve this. Adding it ties the app to money disputes. | Recommend Splitwise or similar. Optionally display field cost info on game details as text. Already marked out of scope. |
| Mobile native app | "Everyone uses phones" | Building native iOS + Android triples scope. A responsive web app with PWA capabilities covers mobile use cases for a friend group. | Progressive Web App (PWA) with installable home screen shortcut. Responsive design. Already marked web-first in PROJECT.md. |
| Opponent team management | "We play against other groups sometimes" | Adds entire opponent roster/team management. For casual play, only the result (W/D/L) and our goals matter. | Track only our result and our goals per match. Text field for opponent name if desired. Already out of scope. |
| Detailed match analytics (heatmaps, pass stats) | "Like FIFA stats" | Massive data collection burden. No one in a casual friend group will log pass completion rates. Over-engineering kills the casual vibe. | Stick to goals + result + MVP. These are easy to self-report and create enough engagement. |
| Visible skill ratings / ELO | "So we can see who's best" | Offensive in a friend group. Creates toxicity and arguments. People stop coming if they feel ranked low. | Hidden admin-only tiers for balanced team generation. Public rankings only for positive metrics (games played = commitment, goals, MVPs). |
| Complex tournament brackets | "Let's run internal tournaments" | Huge scope for a feature used maybe twice a year. Better to just use the existing game call system and track manually. | Create individual game calls for tournament matches. Track results normally. Consider as v2+ if demand proves real. |
| Push notifications (native) | "Email is slow, I want instant alerts" | Requires service workers, push API registration, platform-specific handling. Email + PWA badge is sufficient for "game tomorrow" use case (not time-critical). | Email notifications for important events. PWA can show badge. If engagement data shows email open rates are low, revisit with web push notifications (simpler than native push). |

## Feature Dependencies

```
[Google OAuth2 Authentication]
    +-- [Player Profile]
    +-- [Admin Role]
    |       +-- [Game Call Creation]
    |       |       +-- [Player RSVP / Join-Leave]
    |       |       |       +-- [Roster Cap + Waiting List]
    |       |       |       +-- [Attendance Visibility]
    |       |       |       +-- [Ball-Bringing Flag]
    |       |       |       +-- [Random Team Generator]
    |       |       |       +-- [Balanced Team Generator]
    |       |       |       |       +-- requires [Admin Tier Assignment]
    |       |       |       +-- [Post-Game Stats Entry]
    |       |       |       |       +-- [Cumulative Rankings]
    |       |       |       +-- [MVP Voting]
    |       |       |               +-- [Cumulative Rankings]
    |       |       +-- [Email Notifications]
    |       +-- [Automated Recurring Schedule]
    |               +-- [Game Call Creation] (auto-creates)
    +-- [Game History]
            +-- requires [Game Call] + [Post-Game Stats]
```

### Dependency Notes

- **RSVP requires Game Call:** Cannot join a game that does not exist. Game Call CRUD is prerequisite for all attendance features.
- **Roster Cap requires RSVP:** Waiting list logic triggers on join when roster is full. Must build RSVP first, then layer cap enforcement.
- **Balanced Team Generator requires Admin Tiers:** The balancing algorithm needs tier data. Admin must be able to assign tiers before this feature works. Random generator has no such dependency.
- **Rankings require Stats + MVP:** Cumulative rankings aggregate data from post-game stats and MVP votes. These data sources must exist first.
- **Recurring Schedule requires Game Call Creation:** Automation creates game calls from templates. The creation flow must be solid before automating it.
- **Email Notifications require Game Call events:** Notifications fire on game lifecycle events (created, threshold met, player left). Build the game lifecycle first.

## MVP Definition

### Launch With (v1)

Minimum viable product -- replace the WhatsApp "who's coming?" chaos.

- [x] Google OAuth2 login -- frictionless onboarding for the friend group
- [x] Game call CRUD (admin creates, players see) -- the core unit of coordination
- [x] Player RSVP with roster cap and waiting list -- "am I in or not?"
- [x] Minimum player threshold display -- "is this game happening?"
- [x] Attendance list visibility -- "who else is coming?"
- [x] Email notifications (game created, threshold reached/lost, promoted from waitlist) -- drive users back to the app
- [x] Admin role with multi-admin support -- organizers can manage
- [x] Player profiles from Google -- identity without friction

### Add After Validation (v1.x)

Features to add once the core coordination loop is working and people are actually using the app.

- [ ] Post-game stats (self-reported goals, result) -- add after people are reliably using game calls
- [ ] MVP voting -- add alongside stats to create post-game engagement loop
- [ ] Cumulative rankings (games played, goals, MVPs) -- add once there is enough historical data to make rankings meaningful (after ~4-6 weeks)
- [ ] Random team generator -- quick win, add when people start asking "how do we split teams?"
- [ ] Ball-bringing flag -- small feature, add when coordination pain becomes apparent
- [ ] Game history view -- add once there are past games to view

### Future Consideration (v2+)

Features to defer until the product is validated and stable.

- [ ] Balanced team generator with hidden tiers -- complex feature, add only when random teams prove unsatisfying
- [ ] Admin tier assignment UI -- prerequisite for balanced generator, defer together
- [ ] Automated recurring schedule -- add once admins are tired of manually creating the same game every week
- [ ] Time-windowed rankings (monthly, seasonal) -- add when all-time rankings become stale
- [ ] PWA install prompt and offline support -- add once the app is stable enough to warrant "installing"

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Google OAuth2 | HIGH | MEDIUM | P1 |
| Game call CRUD | HIGH | LOW | P1 |
| Player RSVP (join/leave) | HIGH | LOW | P1 |
| Roster cap + waiting list | HIGH | MEDIUM | P1 |
| Min player threshold | HIGH | LOW | P1 |
| Attendance visibility | HIGH | LOW | P1 |
| Email notifications | HIGH | MEDIUM | P1 |
| Admin role + multi-admin | HIGH | LOW | P1 |
| Player profiles (Google) | MEDIUM | LOW | P1 |
| Post-game stats | MEDIUM | MEDIUM | P2 |
| MVP voting | MEDIUM | MEDIUM | P2 |
| Random team generator | MEDIUM | LOW | P2 |
| Ball-bringing flag | LOW | LOW | P2 |
| Game history | MEDIUM | LOW | P2 |
| Cumulative rankings | MEDIUM | MEDIUM | P2 |
| Balanced team generator | MEDIUM | HIGH | P3 |
| Admin tier assignment | LOW | MEDIUM | P3 |
| Recurring schedule automation | MEDIUM | MEDIUM | P3 |
| PWA capabilities | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for launch -- the coordination loop
- P2: Should have, add in first month -- engagement and stats loop
- P3: Nice to have, future consideration -- automation and advanced features

## Competitor Feature Analysis

| Feature | TeamSnap | Spond | Heja | Plei/OpenSports | Our Approach |
|---------|----------|-------|------|-----------------|--------------|
| RSVP / availability | Yes, full availability system | Yes, core feature | Yes | Yes | Yes -- core. Simpler than TeamSnap (no "maybe" status, just in/out/waitlist). |
| Roster cap | Yes (team-level) | No hard cap | No | Yes (per game) | Yes -- per-game cap with auto-promote from waitlist. Matches pickup game model. |
| Min player threshold | No | No | No | Some have it | Yes -- unique for casual groups. "Is this game happening?" is the key question. |
| Stats tracking | Yes (detailed, league-oriented) | Basic | Basic | No | Self-reported goals + W/D/L. Simpler than TeamSnap, richer than Spond. |
| MVP voting | No | No | No | No | Yes -- unique differentiator. Post-game social engagement. |
| Rankings/leaderboards | No (just stats) | No | No | No | Yes -- cumulative leaderboards. Drives friendly competition. |
| Team generator | No | No | No | Random only | Random + balanced (hidden tiers). Balanced mode is unique. |
| Recurring events | Yes | Yes | Yes | Some | Yes -- auto-create game calls on schedule. Standard feature. |
| Chat | Yes | Yes | Yes | Yes | No -- defer to WhatsApp. Correct choice for friend group. |
| Payments | Yes | No | No | Yes | No -- out of scope. |
| Ball-bringing | No | No | No | No | Yes -- unique micro-feature for casual futsal. |
| Notifications | Push + email | Push + email | Push | Push + email | Email only initially. PWA later. Sufficient for day-before game coordination. |

## Sources

- Training data knowledge of TeamSnap, Spond, Heja, Plei, OpenSports, and Ballerz feature sets (LOW-MEDIUM confidence; not live-verified)
- PROJECT.md requirements and constraints (HIGH confidence; directly provided)
- Domain experience with amateur sports coordination patterns (MEDIUM confidence)

**Note:** Web search was unavailable during this research session. Competitor feature details are based on training data (cutoff ~May 2025) and may not reflect recent changes. Recommend verifying competitor positioning if strategic decisions depend on it.

---
*Feature research for: Amateur futsal team coordination platform*
*Researched: 2026-03-13*
