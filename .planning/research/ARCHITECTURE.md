# Architecture Research

**Domain:** Team management / sports coordination platform (amateur futsal)
**Researched:** 2026-03-13
**Confidence:** MEDIUM (based on training data for Svelte 5 + Express.js + PostgreSQL patterns; no live verification available)

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                       Client (Browser)                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │  Auth    │  │  Games   │  │  Stats   │  │  Admin   │        │
│  │  Views   │  │  Views   │  │  Views   │  │  Views   │        │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘        │
│       └──────────────┴─────────────┴──────────────┘              │
│                       Svelte 5 SPA                               │
│              (Runes for state, fetch for API)                    │
├──────────────────────────────────────────────────────────────────┤
│                       HTTP (JSON REST)                           │
├──────────────────────────────────────────────────────────────────┤
│                     Express.js API Server                        │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │  Auth    │  │  Game    │  │  Stats   │  │  Scheduler│        │
│  │  Routes  │  │  Routes  │  │  Routes  │  │  (cron)   │        │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘        │
│       └──────────────┴─────────────┴──────────────┘              │
│                    Service Layer                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │  Auth    │  │  Game    │  │  Stats   │  │  Email   │        │
│  │  Service │  │  Service │  │  Service │  │  Service │        │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘        │
│       └──────────────┴─────────────┴──────────────┘              │
│                    Data Access Layer                              │
├──────────────────────────────────────────────────────────────────┤
│                       PostgreSQL                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │  users   │  │  games   │  │  stats   │  │  schedule │        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
├──────────────────────────────────────────────────────────────────┤
│                    External Services                             │
│  ┌──────────────────┐  ┌──────────────────┐                     │
│  │  Google OAuth2   │  │  Email (Resend)  │                     │
│  └──────────────────┘  └──────────────────┘                     │
└──────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| Svelte 5 SPA | UI rendering, client state, routing | Svelte 5 with runes (`$state`, `$derived`), svelte-spa-router or custom hash router |
| Express.js API | HTTP request handling, validation, auth middleware | Express with route modules, JWT session tokens |
| Auth Module | Google OAuth2 flow, session management, role checks | Passport.js with Google strategy, or manual OAuth2 with `google-auth-library` |
| Game Module | Game CRUD, roster management, waiting list logic | Service layer with transactional DB operations for roster cap enforcement |
| Stats Module | Goal reporting, MVP voting, rankings computation | Aggregate queries in PostgreSQL, cached where needed |
| Scheduler | Recurring game creation from admin templates | `node-cron` running inside the Express process |
| Email Service | Threshold notifications (min players reached/dropped) | Resend or SendGrid SDK, triggered by game service events |
| PostgreSQL | Persistent storage, relational integrity, aggregations | Managed via migrations (e.g., `node-pg-migrate` or Knex migrations) |

## Recommended Project Structure

```
partio_a_do_gole/
├── client/                    # Svelte 5 frontend
│   ├── src/
│   │   ├── lib/
│   │   │   ├── components/    # Reusable UI components
│   │   │   │   ├── GameCard.svelte
│   │   │   │   ├── PlayerList.svelte
│   │   │   │   ├── RosterSlot.svelte
│   │   │   │   └── StatTable.svelte
│   │   │   ├── stores/        # Shared reactive state (runes)
│   │   │   │   ├── auth.svelte.js
│   │   │   │   ├── games.svelte.js
│   │   │   │   └── stats.svelte.js
│   │   │   ├── api/           # API client functions
│   │   │   │   ├── client.js  # Base fetch wrapper with auth headers
│   │   │   │   ├── games.js
│   │   │   │   ├── stats.js
│   │   │   │   └── auth.js
│   │   │   └── utils/         # Formatters, constants, helpers
│   │   ├── routes/            # Page-level components
│   │   │   ├── Home.svelte
│   │   │   ├── GameDetail.svelte
│   │   │   ├── Stats.svelte
│   │   │   ├── Rankings.svelte
│   │   │   ├── Login.svelte
│   │   │   └── admin/
│   │   │       ├── Dashboard.svelte
│   │   │       ├── Schedule.svelte
│   │   │       └── TeamGenerator.svelte
│   │   ├── App.svelte         # Root component with router
│   │   └── main.js            # Entry point
│   ├── public/
│   ├── package.json
│   └── vite.config.js
├── server/                    # Express.js backend
│   ├── src/
│   │   ├── routes/            # Express route handlers
│   │   │   ├── auth.js
│   │   │   ├── games.js
│   │   │   ├── stats.js
│   │   │   └── admin.js
│   │   ├── services/          # Business logic
│   │   │   ├── auth.js
│   │   │   ├── game.js
│   │   │   ├── roster.js      # Join/leave/waiting list logic
│   │   │   ├── stats.js
│   │   │   ├── scheduler.js   # Recurring game creation
│   │   │   ├── teamGenerator.js
│   │   │   └── email.js
│   │   ├── middleware/         # Express middleware
│   │   │   ├── authenticate.js
│   │   │   ├── authorize.js   # Admin role check
│   │   │   └── validate.js
│   │   ├── db/                # Database layer
│   │   │   ├── pool.js        # pg Pool configuration
│   │   │   ├── queries/       # Parameterized SQL per domain
│   │   │   │   ├── games.js
│   │   │   │   ├── users.js
│   │   │   │   ├── stats.js
│   │   │   │   └── roster.js
│   │   │   └── migrations/    # Schema migrations
│   │   ├── config/            # Environment config
│   │   │   └── index.js
│   │   └── app.js             # Express app setup
│   ├── package.json
│   └── server.js              # Entry point (starts listening)
├── shared/                    # Shared constants/types (optional)
│   └── gameTypes.js           # 5v5, 7v7, 11v11 config
├── docker-compose.yml         # PostgreSQL for local dev
└── package.json               # Root workspace (optional)
```

### Structure Rationale

- **client/ and server/ separation:** Clear boundary between frontend and backend. Each has its own `package.json` and dependency tree. No framework coupling (unlike SvelteKit which bundles both).
- **services/ layer:** Business logic lives here, not in route handlers. Routes handle HTTP concerns (parsing, status codes), services handle domain logic (roster cap enforcement, voting rules). This makes logic testable without HTTP.
- **db/queries/ per domain:** Raw SQL in organized modules rather than an ORM. For a small app with clear relational data, parameterized SQL via `pg` is simpler and more performant than Sequelize/Prisma overhead. Migrations handle schema changes.
- **lib/stores/ with Svelte 5 runes:** Svelte 5 replaces stores with runes. Shared state uses `$state` in module-level `.svelte.js` files that components import directly.
- **routes/ (client) as pages:** Page-level components correspond to routes. Keeps navigation structure visible in the file tree.
- **shared/:** Game type configurations (player counts, thresholds) used by both client validation and server enforcement. Avoids duplicating magic numbers.

## Architectural Patterns

### Pattern 1: Thin Routes, Fat Services

**What:** Route handlers only parse HTTP input, call a service, and format the HTTP response. All business logic lives in services.
**When to use:** Always. This is the default pattern for Express apps.
**Trade-offs:** Slightly more files, but services become independently testable and reusable (e.g., scheduler calls game service directly, not through HTTP).

**Example:**
```javascript
// routes/games.js -- thin
router.post('/:id/join', authenticate, async (req, res) => {
  try {
    const result = await gameService.joinGame(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    if (err.code === 'ROSTER_FULL') return res.status(409).json({ error: err.message });
    throw err;
  }
});

// services/roster.js -- fat (business logic here)
async function joinGame(gameId, userId) {
  return db.transaction(async (client) => {
    const game = await queries.games.getById(client, gameId);
    const rosterCount = await queries.roster.countConfirmed(client, gameId);
    if (rosterCount >= game.max_players) {
      await queries.roster.addToWaitingList(client, gameId, userId);
      return { status: 'waiting_list', position: rosterCount - game.max_players + 1 };
    }
    await queries.roster.addPlayer(client, gameId, userId);
    await checkThresholdNotification(client, game, rosterCount + 1);
    return { status: 'confirmed' };
  });
}
```

### Pattern 2: Transactional Roster Operations

**What:** All roster mutations (join, leave, auto-promote from waiting list) happen inside a database transaction to prevent race conditions around the player cap.
**When to use:** Any operation that reads a count then writes based on it (classic TOCTOU issue).
**Trade-offs:** Slightly slower due to serialization, but correctness is non-negotiable for a capped roster.

**Example:**
```javascript
// Leaving a game must atomically promote the next waiting player
async function leaveGame(gameId, userId) {
  return db.transaction(async (client) => {
    await queries.roster.removePlayer(client, gameId, userId);
    const nextWaiting = await queries.roster.getNextWaiting(client, gameId);
    if (nextWaiting) {
      await queries.roster.promoteToConfirmed(client, gameId, nextWaiting.user_id);
      // Notify promoted player
    }
    const newCount = await queries.roster.countConfirmed(client, gameId);
    const game = await queries.games.getById(client, gameId);
    await checkThresholdNotification(client, game, newCount);
  });
}
```

### Pattern 3: Svelte 5 Runes for Shared State

**What:** Use `$state` and `$derived` in `.svelte.js` module files for shared client state instead of Svelte 4 stores.
**When to use:** Any state accessed by multiple components (current user, games list, active game detail).
**Trade-offs:** Runes are Svelte 5's native reactivity model. Simpler than stores, but requires `.svelte.js` file extension for the compiler to process runes.

**Example:**
```javascript
// lib/stores/auth.svelte.js
let user = $state(null);
let loading = $state(true);

export function getAuth() {
  return {
    get user() { return user; },
    get loading() { return loading; },
    get isAdmin() { return user?.role === 'admin'; },
    async init() {
      loading = true;
      const res = await fetch('/api/auth/me');
      user = res.ok ? await res.json() : null;
      loading = false;
    },
    logout() { user = null; }
  };
}
```

### Pattern 4: Event-Driven Notifications (In-Process)

**What:** When roster changes cross a threshold (min players reached, or dropped below), trigger email notifications as a side effect within the service layer. No message queue needed at this scale.
**When to use:** Small-scale apps where eventual consistency within the same process is fine.
**Trade-offs:** Simpler than a message bus. If email sending fails, the roster operation still succeeds (fire-and-forget with error logging). At scale (thousands of games), you would want a queue -- but this app has ~20 players.

## Data Flow

### Request Flow (Client to Server)

```
[User clicks "Join Game"]
    |
[Svelte component] --> [API client (fetch + auth header)]
    |
[Express router] --> [authenticate middleware] --> [route handler]
    |
[Game service] --> [roster.joinGame() in transaction]
    |
[PostgreSQL] <-- [parameterized SQL via pg]
    |
[Response JSON] --> [Svelte updates $state] --> [UI re-renders]
```

### Authentication Flow

```
[User clicks "Login with Google"]
    |
[Redirect to Google OAuth2 consent screen]
    |
[Google redirects back with auth code]
    |
[Express /auth/callback] --> [Exchange code for tokens]
    |
[Fetch Google profile] --> [Upsert user in DB]
    |
[Issue JWT (or session cookie)] --> [Return to client]
    |
[Client stores token] --> [Sends in Authorization header on every request]
```

### Recurring Schedule Flow

```
[Admin sets recurring schedule: "Every Tuesday & Thursday, 20:00, Location X"]
    |
[Stored in recurring_schedules table]
    |
[node-cron job runs every morning at 08:00]
    |
[Check: any schedule for tomorrow?]
    |  YES
[Auto-create game call with configured defaults]
    |
[Players see new game in upcoming list]
```

### Threshold Notification Flow

```
[Player joins/leaves game]
    |
[Roster service checks count vs. minimum threshold]
    |
[Count crosses threshold?]
    |  YES (in either direction)
[Email service sends notification to all confirmed players]
    |
["We have enough players!" or "We dropped below minimum"]
```

### Key Data Flows

1. **Game lifecycle:** Created (manually or by scheduler) --> Players join/leave --> Game time passes --> Admin marks complete --> Stats entered --> MVP votes cast --> Rankings updated
2. **Roster management:** Join request --> Check cap --> Confirm or waitlist --> On leave, auto-promote next --> Threshold checks fire notifications
3. **Stats aggregation:** Per-game goals/results entered --> Aggregated by player across all games --> Rankings computed (games played, goals, MVPs)

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 1-50 users (this project) | Single Express process, single PostgreSQL instance, no caching needed. This is the target scale. |
| 50-500 users | Still fine as-is. Add connection pooling config tuning if needed. Consider rate limiting on public endpoints. |
| 500+ users | Would need: separate worker for scheduled jobs, Redis for session store, email queue. Very unlikely for this use case. |

### Scaling Priorities

1. **First bottleneck:** Database connections. Use `pg` Pool with sensible defaults (max 10 connections). For 20-50 concurrent users this is more than enough.
2. **Second bottleneck:** Email delivery during burst notifications. Use async fire-and-forget pattern so roster operations don't block on email API calls.

**Honest assessment:** This app serves a single futsal group of ~20-30 people. Architecture should optimize for simplicity and maintainability, not scale. Do not over-engineer.

## Anti-Patterns

### Anti-Pattern 1: ORM for Simple Queries

**What people do:** Reach for Sequelize or TypeORM because "you should use an ORM."
**Why it's wrong:** For a small app with clear relational data and moderate query complexity (aggregations for rankings, transactional roster ops), an ORM adds abstraction overhead, migration quirks, and makes it harder to write the specific SQL you need. Debugging generated SQL is painful.
**Do this instead:** Use `pg` directly with parameterized queries. Use a migration tool (`node-pg-migrate`) for schema changes. Write SQL you can read and optimize.

### Anti-Pattern 2: SvelteKit When You Don't Need SSR

**What people do:** Default to SvelteKit because it's the "official" way.
**Why it's wrong for this project:** SvelteKit is a full-stack meta-framework with SSR, file-based routing, and its own server. This project already has Express.js as the backend. Using SvelteKit would mean either (a) fighting its server to proxy to Express, or (b) replacing Express with SvelteKit's server, losing the explicit API design. For a behind-login app with no SEO needs, SSR adds complexity with zero benefit.
**Do this instead:** Use Svelte 5 with Vite as a pure SPA. Express serves the API. In production, serve the built SPA as static files from Express or a CDN.

### Anti-Pattern 3: Optimistic UI Without Conflict Resolution

**What people do:** Immediately update UI on join/leave, then sync with server.
**Why it's wrong:** Roster has a hard cap. Two players joining "simultaneously" with optimistic UI could both see confirmation, then one gets rejected. For a 12-slot roster, this creates real confusion.
**Do this instead:** Use server-authoritative state for roster operations. Show a loading spinner during join/leave. It's a 100ms round trip for a local server -- the UX cost is negligible, and correctness matters.

### Anti-Pattern 4: Storing Computed Rankings

**What people do:** Maintain a separate rankings table updated on every stat change.
**Why it's wrong:** With 20-30 players and <200 games per year, computing rankings from source data is instant. A materialized ranking adds write complexity, staleness bugs, and sync issues.
**Do this instead:** Compute rankings on read with SQL aggregations (`GROUP BY`, `ORDER BY`, window functions). PostgreSQL handles this trivially at this data volume.

### Anti-Pattern 5: Role-Based Access in the Client Only

**What people do:** Hide admin UI elements and assume that's sufficient authorization.
**Why it's wrong:** Anyone can call the API directly. Admin-only operations (schedule management, tier assignment, team generation with tiers) must be enforced server-side.
**Do this instead:** Admin middleware on Express routes. Client-side hiding is UX, not security.

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Google OAuth2 | Authorization code flow via redirect | Use `google-auth-library` for token exchange. Store Google ID + profile in users table. Refresh tokens not needed (re-auth on session expiry is fine for this use case). |
| Email (Resend recommended) | REST API calls from email service | Resend has a generous free tier (100 emails/day) sufficient for this app. Send transactional emails for threshold notifications only. Use a single verified sender domain. |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Client <-> Server | REST JSON over HTTP | JWT in Authorization header. No WebSocket needed -- polling or manual refresh is fine for game updates at this frequency. |
| Routes <-> Services | Direct function calls | Services are plain JS modules imported by routes. No IoC container needed. |
| Services <-> Database | `pg` Pool with parameterized SQL | Services call query modules that return plain objects. No ORM layer. |
| Scheduler <-> Services | Direct function calls (in-process) | `node-cron` calls `gameService.createFromSchedule()` directly. Same process, same DB pool. |
| Services <-> Email | Async function call (fire-and-forget) | `emailService.sendThresholdNotification()` is awaited but failures are caught and logged, never blocking the main operation. |

## Build Order (Dependency Graph)

This ordering reflects actual implementation dependencies -- what must exist before the next thing can work.

```
Phase 1: Foundation
  Database schema + migrations
  Express app skeleton + middleware
  Svelte 5 SPA skeleton + routing
  Google OAuth2 (login/logout/session)
    |
Phase 2: Core Game Loop
  Game CRUD (create, read, list)
  Roster join/leave with cap + waiting list (depends on: games, auth)
  Game detail view with player list (depends on: roster)
    |
Phase 3: Automation + Notifications
  Recurring schedule (depends on: game creation)
  Email notifications at threshold (depends on: roster)
    |
Phase 4: Stats + Rankings
  Post-game stat entry (depends on: completed games)
  MVP voting (depends on: game attendees)
  Cumulative rankings (depends on: stats)
    |
Phase 5: Team Generation
  Random team generator (depends on: roster)
  Balanced team generator with hidden tiers (depends on: roster + admin role)
```

**Build order rationale:**
- Auth must come first because every other feature requires knowing who the user is and their role.
- Game CRUD + roster is the core value proposition ("can I play tomorrow?") and should ship as early as possible for validation.
- Stats and rankings are post-game features -- they require games to have happened, so they naturally come later.
- Team generation is a nice-to-have that depends on having a confirmed roster, making it a natural final phase.
- Notifications and scheduling are automation layers on top of the core game loop.

## Database Schema (Conceptual)

```
users
  id              SERIAL PRIMARY KEY
  google_id       TEXT UNIQUE NOT NULL
  email           TEXT NOT NULL
  name            TEXT NOT NULL
  avatar_url      TEXT
  role            TEXT DEFAULT 'player'    -- 'player' | 'admin'
  tier            INTEGER                  -- admin-only, hidden from players
  created_at      TIMESTAMPTZ

games
  id              SERIAL PRIMARY KEY
  title           TEXT
  game_type       TEXT NOT NULL            -- '5v5' | '7v7' | '11v11'
  category        TEXT NOT NULL            -- 'training' | 'match'
  location        TEXT
  scheduled_at    TIMESTAMPTZ NOT NULL
  max_players     INTEGER DEFAULT 12
  min_players     INTEGER                  -- derived from game_type (10, 14, 22)
  status          TEXT DEFAULT 'open'      -- 'open' | 'completed' | 'cancelled'
  result          TEXT                     -- 'win' | 'loss' | 'draw' (null until completed)
  created_by      INTEGER REFERENCES users(id)
  created_at      TIMESTAMPTZ

game_players
  game_id         INTEGER REFERENCES games(id)
  user_id         INTEGER REFERENCES users(id)
  status          TEXT NOT NULL            -- 'confirmed' | 'waiting'
  position        INTEGER                 -- waiting list order
  bringing_ball   BOOLEAN DEFAULT false
  joined_at       TIMESTAMPTZ
  PRIMARY KEY (game_id, user_id)

game_goals
  id              SERIAL PRIMARY KEY
  game_id         INTEGER REFERENCES games(id)
  user_id         INTEGER REFERENCES users(id)
  goals           INTEGER NOT NULL DEFAULT 0

mvp_votes
  game_id         INTEGER REFERENCES games(id)
  voter_id        INTEGER REFERENCES users(id)
  voted_for_id    INTEGER REFERENCES users(id)
  PRIMARY KEY (game_id, voter_id)          -- one vote per player per game

recurring_schedules
  id              SERIAL PRIMARY KEY
  day_of_week     INTEGER NOT NULL         -- 0=Sun, 1=Mon, ..., 6=Sat
  time            TIME NOT NULL
  location        TEXT
  game_type       TEXT NOT NULL
  max_players     INTEGER DEFAULT 12
  active          BOOLEAN DEFAULT true
  created_by      INTEGER REFERENCES users(id)
```

## Sources

- Svelte 5 runes documentation (training data, MEDIUM confidence -- verify runes API against current Svelte 5 docs)
- Express.js established patterns (HIGH confidence -- stable, well-documented)
- PostgreSQL and `pg` library patterns (HIGH confidence -- stable for years)
- Google OAuth2 authorization code flow (HIGH confidence -- well-documented standard)
- General team management platform patterns (MEDIUM confidence -- based on domain analysis, not specific competitor teardowns)

---
*Architecture research for: Partio a do Gole (futsal team management)*
*Researched: 2026-03-13*
