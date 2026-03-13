# Project Research Summary

**Project:** Partio a do Gole
**Domain:** Amateur futsal team coordination and pickup game management
**Researched:** 2026-03-13
**Confidence:** MEDIUM

## Executive Summary

Partio a do Gole is a private team coordination app for a single futsal friend group (~20-30 players). The core product replaces WhatsApp coordination chaos with a structured game call system: admins create games, players RSVP, the app enforces a roster cap with a waiting list, and email notifications drive engagement. This is not a league management platform — it is a lightweight, behind-login SPA that needs to feel fast and frictionless above all else.

The recommended architecture is a Svelte 5 SPA (static build via adapter-static) fronting an Express.js REST API backed by PostgreSQL. This is the cleanest interpretation of the user-specified stack. SSR via SvelteKit adds no value because there are no public pages and no SEO requirements. The entire backend fits in a single Node.js process with an in-process cron scheduler — no Redis, no worker queues, no microservices. The app should optimize for simplicity and correctness over scale; the scale simply does not justify complexity.

The single biggest technical risk is the roster race condition: two players joining simultaneously when one spot remains must not both succeed. This must be solved with database-level locking from day one, not application-level checks. Secondary risks are notification spam (threshold flapping causing email fatigue) and tier data leakage in the balanced team generator (social damage if players discover their hidden skill ratings). Both are well-understood problems with clear prevention strategies documented in the research.

## Key Findings

### Recommended Stack

The stack is anchored by user-specified choices: Svelte 5, Express.js 4.x, and PostgreSQL 16+. The research strongly recommends Drizzle ORM over Prisma for the data layer — it is lighter, type-safe, and stays close to SQL without a code generation step. Passport.js with `passport-google-oauth20` handles Google OAuth2 through server-side sessions backed by `connect-pg-simple`, avoiding JWT complexity entirely. Resend handles transactional email with a generous free tier sufficient for a 20-person group. Tailwind CSS v4 and bits-ui provide the UI layer. The architecture is deployed as a single monorepo with `frontend/` and `backend/` directories sharing a `shared/` TypeScript types package.

**Core technologies:**
- Svelte 5 + SvelteKit (adapter-static): Frontend SPA — runes model is cleaner than Svelte 4 stores; compiles to minimal JS
- Express.js 4.x: REST API — mature ecosystem, every middleware works, straightforward migration to v5 later
- PostgreSQL 16+: Database — relational data model is correct for games, stats, rankings; avoid MongoDB/NoSQL
- Drizzle ORM + drizzle-kit: Data layer — type-safe SQL without Prisma's heavy runtime
- Passport.js + express-session + connect-pg-simple: Auth — server sessions in PostgreSQL; simpler and more secure than JWTs for this use case
- Resend: Email — simple API, free tier covers 100 emails/day (more than sufficient)
- node-cron: Scheduler — in-process cron for recurring game creation; no separate worker needed at this scale
- Tailwind CSS v4 + bits-ui: UI — utility CSS plus accessible headless components; both Svelte 5 compatible
- Zod: Validation — shared schemas across frontend and backend, inferred TypeScript types

**Verify all versions before installing** — research was conducted without live npm access.

### Expected Features

The feature research identified a clear three-tier structure aligned with user validation stages. The core MVP replaces WhatsApp coordination. Post-MVP adds engagement through stats and social features. Future consideration covers automation and advanced team management.

**Must have (table stakes — v1 launch):**
- Google OAuth2 login — frictionless onboarding; users expect no username/password for a friend group app
- Game call CRUD (admin creates, all players view) — the core unit of the product
- Player RSVP (join/leave) with roster cap and auto-promote waiting list — "am I in or not?"
- Minimum player threshold display — "is this game actually happening?"
- Attendance list visibility — "who else is coming?" is the main social motivator to join
- Email notifications (game created, threshold reached/lost, promoted from waitlist) — without this, nobody checks the app
- Admin role with multi-admin support — 2-3 organizers can manage without bottleneck
- Player profiles from Google OAuth — identity with zero friction

**Should have (competitive differentiators — v1.x):**
- Post-game stats (self-reported goals, W/D/L result) — adds engagement loop beyond attendance
- MVP voting — unique post-game social feature; no competitor has this for casual groups
- Cumulative rankings (games played, goals, MVPs) — turns play into a persistent season narrative
- Random team generator — quick win; frequently requested when groups start playing
- Ball-bringing flag — unique micro-feature for futsal; no competitor addresses this
- Game history view — natural add-on once past games accumulate

**Defer to v2+:**
- Balanced team generator with hidden tiers — high complexity; defer until random teams prove unsatisfying
- Admin tier assignment UI — prerequisite for balanced generator; defer together
- Automated recurring schedule — add once admins are tired of weekly manual game creation
- PWA install prompt and offline support — add when app is stable enough to warrant "installing"

### Architecture Approach

The system is a classic three-layer architecture: a Svelte 5 SPA communicating over REST JSON with an Express.js API, which in turn talks to PostgreSQL. The key structural decision is the Thin Routes / Fat Services pattern — route handlers parse HTTP and delegate to service modules that own all business logic. This makes services independently testable and reusable (the cron scheduler calls game services directly without going through HTTP). All roster mutations use database transactions to prevent race conditions. The frontend uses Svelte 5 runes in `.svelte.js` module files for shared state rather than Svelte 4 stores.

**Major components:**
1. Svelte 5 SPA (client/) — UI rendering, routing, client state with runes; built to static files served by Express in production
2. Express.js API (server/) — routes, middleware (authenticate, authorize, validate), service layer, database queries
3. Auth Module — Passport.js Google OAuth2, server-side sessions, httpOnly cookies, PostgreSQL session store
4. Game Module — game CRUD, transactional roster join/leave/promote, threshold checks
5. Stats Module — goal reporting, MVP voting with constraints, aggregate rankings computed on read
6. Scheduler — `node-cron` inside the Express process, creates recurring game calls daily
7. Email Service — Resend-based fire-and-forget threshold notifications; async to avoid blocking roster operations
8. PostgreSQL — source of truth for all state; schema covers `users`, `games`, `game_players`, `game_goals`, `mvp_votes`, `recurring_schedules`

### Critical Pitfalls

1. **Roster race condition (double-booking last spot)** — Use `SELECT ... FOR UPDATE` on the game row and a single atomic transaction for all join/leave/promote operations. Never check count then insert in separate queries. Add a DB-level constraint as a safety net. Must be correct from day one — this is the most-used feature.

2. **Notification threshold flapping (email spam)** — Track `notified_at` per transition per game. After sending "minimum reached," do not send "below minimum" for at least 30 minutes. Send "below minimum" only when the game is within 24 hours. A notification log prevents duplicate sends. Design the notification state machine before writing any email-sending code.

3. **Google OAuth2 session mismanagement** — Store session ID in httpOnly, secure cookies only; never expose tokens to the frontend. Use `connect-pg-simple` for server-side sessions. Validate the Google ID token server-side on every authentication. Set session expiry with rolling refresh (7 days is reasonable). Do not use JWTs.

4. **Hidden tier data leakage** — The team generation API must return only player name/ID arrays, never tier values. Add randomness within tiers so the output is not deterministic and cannot be reverse-engineered. Conduct a dev-tools inspection of all non-admin API responses before shipping the balanced team generator.

5. **Self-reported stats without guardrails** — Record the game result (total score) before allowing individual goal claims. Validate server-side that claimed goals do not exceed team totals. Lock stat entry to a 48-hour window after game time. Stats only submittable on games with `status = 'completed'`.

## Implications for Roadmap

Based on the dependency graph from ARCHITECTURE.md and the pitfall phase mappings from PITFALLS.md, five phases emerge naturally.

### Phase 1: Foundation and Core Coordination Loop

**Rationale:** Auth is a hard prerequisite for everything. Game CRUD and roster management are the core value proposition — they must ship early for validation and they are the foundation all other features build on. The two most critical pitfalls (race condition, OAuth mismanagement) both live here and must be solved correctly from day one.

**Delivers:** A working app that replaces WhatsApp for "who's coming on Tuesday?" — the stated primary goal.

**Addresses:** Google OAuth2 login, player profiles, game call CRUD, player RSVP, roster cap with waiting list, minimum threshold display, attendance list visibility, admin role.

**Avoids:** Roster race condition (transactional joins from day one), OAuth token mismanagement (httpOnly sessions, server-side validation), waiting list promotion cascade (atomic transaction for leave + promote).

### Phase 2: Notifications and Email

**Rationale:** Without notifications, users must check the app unprompted — engagement will be low. Email is the primary re-engagement mechanism for a web-first app with no push notifications. This must be built before the app is shared with real users, or the core coordination loop will fail in practice. Notification spam is a real risk that damages trust immediately.

**Delivers:** Email-driven engagement loop: users are pulled back to the app when games are created and when threshold is reached or lost.

**Addresses:** Email notifications (game created, threshold reached/lost, promoted from waitlist).

**Avoids:** Threshold flapping / notification spam (design notification state machine with debouncing and `notified_at` tracking before writing any send logic).

### Phase 3: Post-Game Engagement (Stats, MVP, Rankings)

**Rationale:** These features require completed games to exist and meaningful data to accumulate before they add value. Research suggests waiting 4-6 weeks of real usage before adding rankings to make them meaningful. Stats and MVP are an integrated loop — add them together. This phase is the primary engagement driver post-launch.

**Delivers:** Post-game social engagement loop: goals reported, MVP voted, cumulative rankings updated, friendly competition narrative.

**Addresses:** Post-game stats (goals, W/D/L), MVP voting, cumulative rankings (games played, goals, MVPs), game history view.

**Avoids:** Self-reported stats without guardrails (server-side total validation, time-lock, `status = 'completed'` check), MVP vote manipulation (unique constraint, attendance check, no self-voting, tie rules defined upfront).

### Phase 4: Convenience Features

**Rationale:** These are small, independently useful features that add coordination value without requiring new data or complex logic. Ball-bringing and team generators both depend on an established roster. This phase is a natural "polish and convenience" round after the engagement loop is validated.

**Delivers:** Quick wins that improve the physical coordination experience at the pitch.

**Addresses:** Random team generator, ball-bringing flag, game history refinements.

**Avoids:** Standard patterns, low pitfall risk in this phase.

### Phase 5: Automation and Advanced Features

**Rationale:** Automation (recurring schedule) is a convenience that removes admin chore but adds operational complexity (ghost games, missed scheduler runs, no exception handling). Balanced team generator requires tier assignment UI and is the highest-complexity feature in the project. Both are best deferred until the core product is stable and validated.

**Delivers:** Admin workflow automation and skill-balanced team fairness.

**Addresses:** Automated recurring schedule, balanced team generator with hidden tiers, admin tier assignment UI.

**Avoids:** Ghost games from scheduler (admin confirmation step for auto-created games, error logging, blackout dates), hidden tier data leakage (full API security review of all non-admin responses before shipping).

### Phase Ordering Rationale

- Auth before everything: session identity underlies all features including role-based access control
- Roster before notifications: notifications fire on roster events; the event source must exist first
- Core loop before engagement features: stats and MVP are meaningless without a history of completed games; building them before users are established is premature optimization
- Convenience features after engagement loop: ball-bringing and team generators are low-value until the group is reliably using the app
- Automation last: operational complexity of the scheduler and the social risk of tier leakage both justify deferral

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (Roster):** The transactional join/leave logic with `SELECT FOR UPDATE` and Drizzle ORM needs implementation-level research — verify exact Drizzle transaction API and `FOR UPDATE` syntax
- **Phase 2 (Notifications):** Resend webhook setup for bounce handling and the notification state machine design both warrant focused planning before implementation
- **Phase 5 (Balanced Team Generator):** The balancing algorithm (distributing hidden tiers evenly across teams) needs specific algorithm research — the research documents the security requirements but not the algorithm itself

Phases with standard patterns (research phase can be skipped):
- **Phase 3 (Stats/MVP/Rankings):** Aggregate SQL queries (`GROUP BY`, window functions) and unique constraint enforcement are well-documented PostgreSQL patterns
- **Phase 4 (Convenience Features):** Random team generator is a shuffle; ball-bringing flag is a boolean — both are trivial implementations

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM | Technology choices are HIGH confidence; exact versions are MEDIUM — no live npm verification was possible, verify all versions before installing |
| Features | MEDIUM | Table stakes features are HIGH confidence based on established competitor analysis; competitor feature details are training-data based (cutoff ~May 2025) and not live-verified |
| Architecture | MEDIUM | Core patterns (thin routes/fat services, transactional roster ops, Svelte 5 runes) are HIGH confidence; Svelte 5 runes API specifics should be verified against current docs |
| Pitfalls | HIGH | All pitfalls are based on well-established software engineering patterns (concurrency, OAuth, notification design, data integrity) that are stable across years |

**Overall confidence:** MEDIUM

### Gaps to Address

- **Exact package versions:** All version numbers in STACK.md are based on training data (May 2025 cutoff). Run `npm view <package> version` for every dependency before `npm install`. Pay particular attention to Tailwind v4 plugin setup (was newly released near cutoff) and bits-ui v1 (Svelte 5 requirement).

- **Balanced team algorithm:** The research documents what the algorithm must achieve (even tier distribution, randomness to prevent reverse-engineering) and its security constraints (tiers never leave the server), but does not specify the implementation. This needs a design decision: simple round-robin by tier? simulated annealing? random shuffle within tier groups? Plan this before Phase 5.

- **Notification state machine design:** The research documents what to avoid (flapping, spam) but the specific state machine (which events trigger emails, what state is tracked, what the cooldown logic looks like) needs to be designed in detail during Phase 2 planning.

- **Drizzle ORM transaction API:** STACK.md recommends Drizzle but ARCHITECTURE.md examples use raw `pg` queries. Decide and document which approach is canonical for this project — mixing both will create inconsistency. The ARCHITECTURE.md anti-pattern note favors raw SQL; STACK.md recommends Drizzle for type safety. Resolve this in Phase 1 planning.

- **Deployment target:** Not specified in the research. The architecture assumes a single Node.js process. Verify the deployment platform (Railway, Render, Fly.io, VPS?) before Phase 1 to ensure the static SPA + Express API serving pattern is compatible.

## Sources

### Primary (HIGH confidence)
- PITFALLS.md — PostgreSQL concurrency patterns (advisory locks, FOR UPDATE), OAuth2 token management, notification design, data integrity patterns
- ARCHITECTURE.md — Express.js established patterns, PostgreSQL + pg library patterns, Google OAuth2 authorization code flow

### Secondary (MEDIUM confidence)
- STACK.md — Technology recommendations based on training data (May 2025 cutoff); Svelte 5 runes API, Drizzle ORM adapter patterns, Tailwind v4 setup
- ARCHITECTURE.md — Svelte 5 runes patterns, team management platform architecture patterns
- FEATURES.md — Competitor feature analysis (TeamSnap, Spond, Heja, Plei, OpenSports, Ballerz) based on training data

### Tertiary (LOW confidence)
- FEATURES.md competitor positioning — not live-verified; competitor apps may have added or removed features since training data cutoff

---
*Research completed: 2026-03-13*
*Ready for roadmap: yes*
