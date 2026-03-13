# Phase 1: Core Coordination Loop - Research

**Researched:** 2026-03-13
**Domain:** Full-stack web application: Authentication, Game Management, Roster Operations
**Confidence:** HIGH

## Summary

Phase 1 is a greenfield full-stack build covering dual authentication (Google OAuth2 + email/password with verification), game CRUD with admin controls, and roster management with cap enforcement, waitlisting, and real-time updates. The stack is Svelte 5 (SvelteKit in SPA mode) for the frontend and Express.js + PostgreSQL for the backend, communicating over a REST API.

The architecture is a **separate frontend/backend** model: SvelteKit builds as a static SPA via `@sveltejs/adapter-static`, and Express.js serves as the API server. During development, Vite proxies API calls to Express. In production, both can be served from the same domain (Express serves the SPA static files and handles `/api/*` routes) or deployed separately behind a reverse proxy. This avoids CORS/cookie headaches entirely.

**Primary recommendation:** Use Drizzle ORM for type-safe database access, Passport.js for auth strategies (Google OAuth2 + local), `express-session` with `connect-pg-simple` for session storage in PostgreSQL, Resend for transactional email, and Server-Sent Events (SSE) for real-time roster updates pushed from Express to the SvelteKit SPA.

<user_constraints>

## User Constraints (from CONTEXT.md)

### Locked Decisions
- Card-based layout for upcoming games with date, time, location, format, category, roster count progress bar, ball-bringing indicator, and first 3-4 confirmed player avatars
- Progress bar fills toward minimum player count with text like "Min reached" or "Need 2 more"
- Tapping a card navigates to a dedicated game detail page (not expand-in-place)
- Single toggle button: "Join Game" / "Leave Game" / "Join Waitlist"
- Game detail page shows Confirmed roster (numbered slots with avatars, names, ball icon) and Waitlist (queue position)
- Auto-promoted waitlisted players see an in-app toast/banner notification + visual status update
- Roster changes update in real-time via WebSocket/SSE -- no manual refresh needed
- Login page: prominent "Sign in with Google" button at top, divider ("or"), then email/password form below
- Players join via admin-generated invite link (shareable in WhatsApp) -- link leads to signup page, account auto-joins team
- First user to sign up automatically becomes admin; can promote 1-2 others
- Email signup: blocked until verified -- "Check your email" screen with resend option, no grace period
- Game history: reverse-chronological list, tabs "Upcoming" (default) / "History"
- Past game detail shows: date, format, location, full attendance list (minimal for Phase 1)
- Training sessions get FULL score/result/stats treatment -- trainings are internal scrimmages, not just practice
- Both training and match categories show W/D/L and score

### Claude's Discretion
- Loading skeleton design for game cards
- Exact spacing, typography, and color palette
- Error state handling (network errors, failed joins)
- WebSocket/SSE implementation choice
- Password reset flow UI details
- Admin panel layout for game creation/editing

### Deferred Ideas (OUT OF SCOPE)
None -- discussion stayed within phase scope

</user_constraints>

<phase_requirements>

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| AUTH-01 | Google OAuth2 login | Passport.js `passport-google-oauth20` strategy with express-session |
| AUTH-02 | Email/password account creation | Passport.js `passport-local` strategy with Argon2 password hashing |
| AUTH-03 | Email verification after signup | Resend transactional email with signed token, verification endpoint |
| AUTH-04 | Password reset via email link | Resend email with signed time-limited token, reset endpoint |
| AUTH-05 | Profile pulled from Google on OAuth login | Google profile data (name, photo) available in Passport verify callback |
| AUTH-06 | Display name on email signup | User table `display_name` field, set during registration |
| AUTH-07 | Session persists across browser refresh | `express-session` + `connect-pg-simple` with httpOnly cookie, 30-day maxAge |
| AUTH-08 | Admin role for game/tier management | `role` column on users table (enum: 'player', 'admin'), middleware guard |
| AUTH-09 | Multiple admins (2-3) | Admin promotion endpoint, role column supports multiple admins |
| GAME-01 | Admin creates game call | POST /api/games with admin middleware guard, Drizzle insert |
| GAME-02 | Game type: 5v5, 7v7, 11v11 | `format` enum column on games table |
| GAME-03 | Game category: training or match | `category` enum column on games table |
| GAME-04 | Admin edit/cancel game | PUT/DELETE /api/games/:id with admin guard |
| GAME-05 | View upcoming games | GET /api/games?status=upcoming, ordered by date ascending |
| GAME-06 | View past games with results/attendance | GET /api/games?status=past with roster join, ordered newest first |
| ROST-01 | Join a game call | POST /api/games/:id/join, transaction: check cap, insert roster entry or waitlist |
| ROST-02 | Leave a game call | DELETE /api/games/:id/leave, transaction: remove + auto-promote first waitlisted |
| ROST-03 | Max player cap enforcement | `max_players` column on games table, check in join transaction |
| ROST-04 | Waitlist overflow | `status` enum on game_players ('confirmed', 'waitlisted'), `waitlist_position` column |
| ROST-05 | Auto-promote from waitlist | Transaction in leave handler: promote lowest-position waitlisted player |
| ROST-06 | Minimum player threshold by format | Derived from format (5v5=10, 7v7=14, 11v11=22), computed on read |
| ROST-07 | See confirmed/waitlisted players + counts | GET /api/games/:id/roster returns grouped players with counts |
| ROST-08 | Ball-bringing flag | `bringing_ball` boolean on game_players table |

</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| SvelteKit | 2.x (Svelte 5) | Frontend framework (SPA mode) | Project constraint; file-based routing, excellent DX |
| Express.js | 4.x | Backend API server | Project constraint; mature, huge ecosystem |
| PostgreSQL | 16+ | Database | Project constraint; relational data fits perfectly |
| Drizzle ORM | 0.38+ | Type-safe database access | TypeScript-native schema, zero codegen, excellent PostgreSQL support |
| drizzle-kit | 0.30+ | Migration tooling | `generate` + `migrate` for SQL migrations |
| Passport.js | 0.7+ | Authentication strategies | De facto Express auth; supports Google OAuth2 + local strategy |
| passport-google-oauth20 | 2.x | Google OAuth2 strategy | Official Passport strategy for Google |
| passport-local | 1.x | Email/password strategy | Standard local auth strategy |
| express-session | 1.18+ | Session management | Server-side sessions with cookie, pairs with Passport |
| connect-pg-simple | 10.x | PostgreSQL session store | Sessions stored in DB, survives server restarts |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| argon2 | 0.41+ | Password hashing | All email/password auth -- gold standard in 2025 |
| resend | 4.x | Transactional email SDK | Verification emails, password reset emails |
| postgres | 3.x | PostgreSQL driver | Used by Drizzle as the underlying pg client (fastest JS driver) |
| cors | 2.x | CORS middleware | Only if frontend/backend on different origins |
| helmet | 8.x | Security headers | All Express responses |
| zod | 3.x | Input validation | All API request body/param validation |
| @sveltejs/adapter-static | 3.x | SPA build adapter | Build SvelteKit as static SPA |
| nanoid | 5.x | ID generation | Invite tokens, verification tokens, password reset tokens |
| date-fns | 4.x | Date formatting/manipulation | Game dates, relative time display |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Drizzle ORM | Raw `pg` client | Drizzle adds type safety + migrations with minimal abstraction overhead |
| Drizzle ORM | Prisma | Prisma has heavier runtime, slower cold starts, custom schema language |
| Argon2 | Bcrypt | Argon2 is newer gold standard; bcrypt still secure but Argon2 preferred for new projects |
| Resend | SendGrid | Resend has simpler DX, generous free tier (100 emails/day), better Node.js SDK |
| SSE | WebSocket | SSE simpler for server-to-client push; roster updates are one-directional; no ws library needed |
| Passport.js | Custom auth middleware | Passport handles strategy pattern, serialization, session integration out of the box |

**Installation (backend):**
```bash
npm install express express-session connect-pg-simple passport passport-google-oauth20 passport-local argon2 drizzle-orm postgres resend cors helmet zod nanoid date-fns
npm install -D drizzle-kit typescript @types/express @types/express-session @types/passport @types/passport-google-oauth20 @types/passport-local @types/cors tsx vitest
```

**Installation (frontend):**
```bash
npx sv create frontend  # Select SvelteKit, Svelte 5, TypeScript
cd frontend
npm install @sveltejs/adapter-static date-fns
npm install -D vitest @testing-library/svelte
```

## Architecture Patterns

### Recommended Project Structure
```
partio_a_do_gole/
├── backend/
│   ├── src/
│   │   ├── db/
│   │   │   ├── schema.ts          # Drizzle schema (all tables)
│   │   │   ├── index.ts           # DB connection + Drizzle instance
│   │   │   └── migrations/        # Generated SQL migrations
│   │   ├── routes/
│   │   │   ├── auth.ts            # Login, register, verify, reset
│   │   │   ├── games.ts           # CRUD for games
│   │   │   └── roster.ts          # Join, leave, roster queries
│   │   ├── middleware/
│   │   │   ├── auth.ts            # isAuthenticated, isAdmin guards
│   │   │   └── validate.ts        # Zod validation middleware
│   │   ├── services/
│   │   │   ├── email.ts           # Resend wrapper
│   │   │   └── tokens.ts          # Token generation/verification
│   │   ├── config/
│   │   │   └── passport.ts        # Passport strategies config
│   │   └── app.ts                 # Express app setup
│   ├── drizzle.config.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── lib/
│   │   │   ├── api/               # API client functions
│   │   │   ├── components/        # Reusable Svelte components
│   │   │   ├── stores/            # Svelte 5 shared state ($state)
│   │   │   └── utils/             # Helpers, formatters
│   │   ├── routes/
│   │   │   ├── +layout.svelte     # Root layout (auth check)
│   │   │   ├── +layout.ts         # ssr=false, prerender=false
│   │   │   ├── login/
│   │   │   ├── register/
│   │   │   ├── verify-email/
│   │   │   ├── reset-password/
│   │   │   ├── games/
│   │   │   │   ├── +page.svelte   # Upcoming/History tabs
│   │   │   │   └── [id]/
│   │   │   │       └── +page.svelte  # Game detail + roster
│   │   │   └── admin/
│   │   │       └── games/
│   │   │           └── +page.svelte  # Game create/edit
│   │   └── app.html
│   ├── svelte.config.js
│   ├── vite.config.ts
│   └── package.json
└── .env                           # Shared env vars
```

### Pattern 1: SPA + Separate API (Single Domain)

**What:** SvelteKit runs in SPA mode (`adapter-static` with `ssr=false`). Express serves the built SPA files and handles `/api/*` routes. In development, Vite proxies `/api` to Express.

**When to use:** Always -- this is the project's architecture.

**Frontend config (`frontend/src/routes/+layout.ts`):**
```typescript
export const ssr = false;
export const prerender = false;
```

**Frontend config (`frontend/svelte.config.js`):**
```javascript
import adapter from '@sveltejs/adapter-static';

export default {
  kit: {
    adapter: adapter({ fallback: 'index.html' })
  }
};
```

**Vite dev proxy (`frontend/vite.config.ts`):**
```typescript
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
});
```

**Express serves SPA in production (`backend/src/app.ts`):**
```typescript
import express from 'express';
import path from 'path';

const app = express();

// API routes
app.use('/api', apiRouter);

// Serve SPA static files in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../../frontend/build')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../../frontend/build/index.html'));
  });
}
```

### Pattern 2: Session-Based Auth with Passport.js

**What:** Express manages sessions in PostgreSQL via `connect-pg-simple`. Passport serializes user ID into session. Cookie is httpOnly + secure in production.

**When to use:** All authenticated routes.

```typescript
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import passport from 'passport';

const PgStore = connectPgSimple(session);

app.use(session({
  store: new PgStore({ pool, createTableIfMissing: true }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  }
}));

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  const user = await db.query.users.findFirst({ where: eq(users.id, id) });
  done(null, user);
});
```

### Pattern 3: Drizzle Schema with Identity Columns

**What:** Modern PostgreSQL schema using identity columns (not serial), enums, and proper relations.

```typescript
import { pgTable, integer, text, varchar, boolean, timestamp, pgEnum } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['player', 'admin']);
export const formatEnum = pgEnum('format', ['5v5', '7v7', '11v11']);
export const categoryEnum = pgEnum('category', ['training', 'match']);
export const rosterStatusEnum = pgEnum('roster_status', ['confirmed', 'waitlisted']);
export const gameStatusEnum = pgEnum('game_status', ['upcoming', 'completed', 'cancelled']);

export const users = pgTable('users', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  email: varchar({ length: 320 }).notNull().unique(),
  passwordHash: text('password_hash'),          // null for Google-only users
  googleId: varchar('google_id', { length: 255 }).unique(),
  displayName: varchar('display_name', { length: 100 }).notNull(),
  avatarUrl: text('avatar_url'),
  role: roleEnum().notNull().default('player'),
  emailVerified: boolean('email_verified').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const games = pgTable('games', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  createdBy: integer('created_by').notNull().references(() => users.id),
  date: timestamp('date').notNull(),
  location: varchar({ length: 255 }).notNull(),
  format: formatEnum().notNull(),
  category: categoryEnum().notNull(),
  maxPlayers: integer('max_players').notNull().default(12),
  status: gameStatusEnum().notNull().default('upcoming'),
  scoreHome: integer('score_home'),
  scoreAway: integer('score_away'),
  result: varchar({ length: 5 }),  // 'W', 'D', 'L' or null
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdateFn(() => new Date()),
});

export const gamePlayers = pgTable('game_players', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  gameId: integer('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id),
  status: rosterStatusEnum().notNull().default('confirmed'),
  waitlistPosition: integer('waitlist_position'),
  bringingBall: boolean('bringing_ball').notNull().default(false),
  joinedAt: timestamp('joined_at').notNull().defaultNow(),
});
```

### Pattern 4: SSE for Real-Time Roster Updates

**What:** Server-Sent Events endpoint on Express pushes roster changes to connected clients. Simpler than WebSocket for one-directional server-to-client updates.

**When to use:** Game detail page -- live roster updates without refresh.

```typescript
// backend: SSE endpoint
app.get('/api/games/:id/events', isAuthenticated, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const gameId = req.params.id;
  const sendEvent = (data: unknown) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Register this connection
  gameEventEmitter.on(`roster:${gameId}`, sendEvent);

  req.on('close', () => {
    gameEventEmitter.off(`roster:${gameId}`, sendEvent);
  });
});

// When roster changes (in join/leave handlers):
gameEventEmitter.emit(`roster:${gameId}`, { type: 'roster_update', roster });
```

```typescript
// frontend: SSE client in Svelte 5
let roster = $state([]);

$effect(() => {
  const eventSource = new EventSource(`/api/games/${gameId}/events`);
  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'roster_update') {
      roster = data.roster;
    }
  };
  return () => eventSource.close();
});
```

### Pattern 5: Invite Link System

**What:** Admin generates a unique invite token. The link (e.g., `/register?invite=TOKEN`) is shared via WhatsApp. On signup, the token is validated and the new user is auto-associated with the team.

```typescript
export const inviteTokens = pgTable('invite_tokens', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  token: varchar({ length: 64 }).notNull().unique(),
  createdBy: integer('created_by').notNull().references(() => users.id),
  usedBy: integer('used_by').references(() => users.id),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
```

### Anti-Patterns to Avoid

- **Storing sessions in memory:** Use `connect-pg-simple` -- memory sessions are lost on restart and don't scale.
- **Rolling your own JWT auth:** The project uses server-side sessions. JWTs add complexity (refresh tokens, revocation) that sessions solve natively.
- **Using `serial` columns:** PostgreSQL recommends `identity` columns. Use `generatedAlwaysAsIdentity()` in Drizzle.
- **Blocking unverified email users with middleware only:** The `emailVerified` flag should be checked at the route level and the frontend should redirect to a verification-pending screen.
- **Polling for roster updates:** Use SSE -- it is simpler, uses less bandwidth, and provides instant updates.
- **Putting Google client secret in frontend code:** All OAuth happens server-side via Passport callback. Frontend only redirects to `/api/auth/google`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Password hashing | Custom hash function | `argon2` library | Timing attacks, salt management, algorithm tuning |
| OAuth2 flow | Manual token exchange | `passport-google-oauth20` | Handles PKCE, token refresh, profile parsing |
| Session management | Cookie parsing + DB lookups | `express-session` + `connect-pg-simple` | Race conditions, session fixation, expiry pruning |
| Input validation | Manual if/else checks | `zod` schemas | Type inference, composable, readable error messages |
| Email sending | Raw SMTP/fetch | `resend` SDK | Deliverability, templating, error handling |
| CSRF protection | Manual token management | `express-session` sameSite cookie | sameSite=lax + httpOnly covers most CSRF vectors |
| Database migrations | Manual SQL scripts | `drizzle-kit generate` + `migrate` | Tracks migration history, type-safe schema changes |
| Token generation | `Math.random()` | `nanoid` or `crypto.randomBytes` | Cryptographic randomness for security tokens |

**Key insight:** Authentication and session management have dozens of subtle security edge cases. Passport.js + express-session handle serialization, session fixation protection, and strategy multiplexing out of the box.

## Common Pitfalls

### Pitfall 1: Cookie Not Sent in SPA Mode
**What goes wrong:** Frontend fetch calls to `/api` don't include the session cookie, causing 401 errors.
**Why it happens:** `fetch()` defaults to `credentials: 'same-origin'` which works when same domain, but can fail if ports differ in dev.
**How to avoid:** Use Vite proxy in dev so frontend and API share the same origin. In production, serve SPA from Express. Always use `credentials: 'include'` in fetch calls.
**Warning signs:** Auth works in Postman but fails in browser.

### Pitfall 2: Race Condition in Roster Join/Leave
**What goes wrong:** Two players join simultaneously, both get confirmed when only one slot remains.
**Why it happens:** Check-then-insert without a transaction or lock.
**How to avoid:** Use a PostgreSQL transaction with `SELECT ... FOR UPDATE` on the game row, or use a serializable transaction. Count confirmed players inside the transaction before inserting.
**Warning signs:** Roster count exceeds max_players.

### Pitfall 3: Waitlist Auto-Promotion Ordering
**What goes wrong:** Wrong player gets promoted from waitlist, or no one gets promoted.
**Why it happens:** Waitlist position not maintained correctly, or promotion logic runs outside the leave transaction.
**How to avoid:** The leave + promote must be a single atomic transaction. Use `waitlist_position` column and promote the player with the lowest position. Re-number remaining waitlist positions.
**Warning signs:** Waitlist order doesn't match join order; gaps in waitlist positions.

### Pitfall 4: Google OAuth Callback URL Mismatch
**What goes wrong:** Google returns "redirect_uri_mismatch" error.
**Why it happens:** Callback URL in Google Console doesn't match the one in Passport config exactly (including port, trailing slash).
**How to avoid:** Set callback URL to `/api/auth/google/callback` in both Google Console and Passport config. In dev, use `http://localhost:3000/api/auth/google/callback` (the Express port, not Vite port).
**Warning signs:** OAuth works locally but breaks in production, or vice versa.

### Pitfall 5: First-User-Is-Admin Bootstrap
**What goes wrong:** No admin exists, so no one can create games or invite others.
**Why it happens:** The first user to sign up must automatically become admin.
**How to avoid:** In the registration handler, check if any users exist (`SELECT count(*) FROM users`). If zero, set the new user's role to 'admin'. This only fires once.
**Warning signs:** Fresh deployment has no way to create games.

### Pitfall 6: Email Verification Token Expiry
**What goes wrong:** User clicks verification link hours/days later and it fails silently.
**Why it happens:** Token expired but error message is unclear.
**How to avoid:** Store token with `expires_at` timestamp. On verification, check expiry and show "Link expired, click to resend" instead of a generic error. Set reasonable TTL (24 hours for verification, 1 hour for password reset).
**Warning signs:** Users report "verification doesn't work" without specifics.

## Code Examples

### Authenticated API Client (Frontend)

```typescript
// frontend/src/lib/api/client.ts
const BASE = '/api';

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (res.status === 401) {
    // Redirect to login
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(error.message);
  }

  return res.json();
}

export const api = {
  getGames: (status: 'upcoming' | 'past') =>
    apiFetch<Game[]>(`/games?status=${status}`),

  getGame: (id: number) =>
    apiFetch<GameDetail>(`/games/${id}`),

  joinGame: (id: number) =>
    apiFetch<void>(`/games/${id}/join`, { method: 'POST' }),

  leaveGame: (id: number) =>
    apiFetch<void>(`/games/${id}/leave`, { method: 'DELETE' }),

  toggleBall: (id: number, bringing: boolean) =>
    apiFetch<void>(`/games/${id}/ball`, {
      method: 'PATCH',
      body: JSON.stringify({ bringingBall: bringing }),
    }),
};
```

### Zod Validation Middleware (Backend)

```typescript
// backend/src/middleware/validate.ts
import { z, ZodSchema } from 'zod';
import { Request, Response, NextFunction } from 'express';

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        message: 'Validation failed',
        errors: result.error.flatten().fieldErrors,
      });
    }
    req.body = result.data;
    next();
  };
}

// Usage:
export const createGameSchema = z.object({
  date: z.string().datetime(),
  location: z.string().min(1).max(255),
  format: z.enum(['5v5', '7v7', '11v11']),
  category: z.enum(['training', 'match']),
  maxPlayers: z.number().int().min(2).max(30).default(12),
});
```

### Auth Guard Middleware (Backend)

```typescript
// backend/src/middleware/auth.ts
import { Request, Response, NextFunction } from 'express';

export function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated() && req.user) {
    return next();
  }
  res.status(401).json({ message: 'Authentication required' });
}

export function isAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated() && req.user?.role === 'admin') {
    return next();
  }
  res.status(403).json({ message: 'Admin access required' });
}

export function isVerified(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated() && req.user?.emailVerified) {
    return next();
  }
  // Google users are always verified; only email users need check
  if (req.user?.googleId) {
    return next();
  }
  res.status(403).json({ message: 'Email verification required' });
}
```

### Transactional Roster Join (Backend)

```typescript
// backend/src/routes/roster.ts -- join handler
import { db } from '../db';
import { games, gamePlayers } from '../db/schema';
import { eq, and, count, sql } from 'drizzle-orm';

async function joinGame(gameId: number, userId: number) {
  return db.transaction(async (tx) => {
    // Lock the game row to prevent race conditions
    const [game] = await tx
      .select()
      .from(games)
      .where(eq(games.id, gameId))
      .for('update');

    if (!game || game.status !== 'upcoming') {
      throw new Error('Game not available');
    }

    // Check if already joined
    const existing = await tx
      .select()
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, userId)));

    if (existing.length > 0) {
      throw new Error('Already joined this game');
    }

    // Count confirmed players
    const [{ confirmedCount }] = await tx
      .select({ confirmedCount: count() })
      .from(gamePlayers)
      .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'confirmed')));

    if (confirmedCount < game.maxPlayers) {
      // Add as confirmed
      await tx.insert(gamePlayers).values({
        gameId, userId, status: 'confirmed',
      });
      return { status: 'confirmed' };
    } else {
      // Add to waitlist
      const [{ maxPos }] = await tx
        .select({ maxPos: sql<number>`COALESCE(MAX(${gamePlayers.waitlistPosition}), 0)` })
        .from(gamePlayers)
        .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.status, 'waitlisted')));

      await tx.insert(gamePlayers).values({
        gameId, userId, status: 'waitlisted', waitlistPosition: maxPos + 1,
      });
      return { status: 'waitlisted', position: maxPos + 1 };
    }
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Svelte 4 `let` + `$:` reactivity | Svelte 5 runes (`$state`, `$derived`, `$effect`) | Oct 2024 | All components use runes syntax |
| PostgreSQL `serial` columns | `identity` columns (GENERATED ALWAYS AS IDENTITY) | PostgreSQL 10+ but adopted in ORMs 2024-2025 | Use Drizzle's `generatedAlwaysAsIdentity()` |
| Bcrypt for password hashing | Argon2id | OWASP/NIST recommendation 2024+ | New projects should use Argon2 |
| Svelte stores (`writable`) | Svelte 5 `$state` in modules | Oct 2024 | Shared state uses module-level `$state` instead of stores |
| `passport-local-mongoose` | Passport.js + Argon2 manual | Ongoing | More control, less magic |
| Drizzle relations v1 | Drizzle relations v2 (`r.many`, `r.one`) | Late 2024 | Newer syntax for relational queries |

**Deprecated/outdated:**
- **Svelte stores (`writable`, `readable`):** Still work but Svelte 5 runes are the new standard. Use `$state` in `.svelte.ts` files for shared state.
- **`serial` primary keys in Drizzle:** Use `integer().generatedAlwaysAsIdentity()` instead.
- **Lucia auth library:** The original Lucia auth library was deprecated in 2024. Its author now recommends rolling your own auth or using alternatives. Passport.js remains stable.

## Open Questions

1. **Deployment Target**
   - What we know: Needs to run PostgreSQL + Express + serve static SPA
   - What's unclear: Specific hosting platform (Railway, Fly.io, VPS, etc.)
   - Recommendation: Code for `adapter-node`-like deployment. Use environment variables for all config. This is a planning concern, not a code concern -- the app will work anywhere that runs Node.js + PostgreSQL.

2. **Minimum Player Threshold Storage**
   - What we know: 5v5=10, 7v7=14, 11v11=22
   - What's unclear: Store in DB or compute from format?
   - Recommendation: Compute on the backend as a pure function from format. No need to store -- it's deterministic. Expose via API response as a computed field.

3. **Score/Result for Phase 1 Game History**
   - What we know: User wants training and match to both show score/W-D-L
   - What's unclear: Who enters the score? When?
   - Recommendation: Include `score_home`, `score_away`, `result` columns on games table now. In Phase 1, admin can enter the score when editing a past game. Full stats self-reporting comes in Phase 3.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 2.x (backend) + Vitest 2.x with @testing-library/svelte (frontend) |
| Config file | `backend/vitest.config.ts` and `frontend/vite.config.ts` (vitest config inline) |
| Quick run command | `cd backend && npx vitest run --reporter=verbose` |
| Full suite command | `cd backend && npx vitest run && cd ../frontend && npx vitest run` |

### Phase Requirements to Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTH-01 | Google OAuth2 login creates/finds user | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "google"` | Wave 0 |
| AUTH-02 | Email/password registration | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "register"` | Wave 0 |
| AUTH-03 | Verification email sent + token works | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "verify"` | Wave 0 |
| AUTH-04 | Password reset flow | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "reset"` | Wave 0 |
| AUTH-07 | Session persists (cookie returned) | integration | `cd backend && npx vitest run src/__tests__/auth.test.ts -t "session"` | Wave 0 |
| AUTH-08 | Admin guard blocks non-admin | unit | `cd backend && npx vitest run src/__tests__/middleware.test.ts -t "admin"` | Wave 0 |
| GAME-01 | Admin creates game | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "create"` | Wave 0 |
| GAME-04 | Admin edits/cancels game | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "edit"` | Wave 0 |
| GAME-05 | List upcoming games | integration | `cd backend && npx vitest run src/__tests__/games.test.ts -t "upcoming"` | Wave 0 |
| ROST-01 | Join game (confirmed) | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "join"` | Wave 0 |
| ROST-02 | Leave game | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "leave"` | Wave 0 |
| ROST-03 | Max cap enforced | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "cap"` | Wave 0 |
| ROST-04 | Waitlist when full | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "waitlist"` | Wave 0 |
| ROST-05 | Auto-promote on leave | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "promote"` | Wave 0 |
| ROST-06 | Min threshold computed correctly | unit | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "threshold"` | Wave 0 |
| ROST-08 | Ball-bringing flag toggle | integration | `cd backend && npx vitest run src/__tests__/roster.test.ts -t "ball"` | Wave 0 |

### Sampling Rate
- **Per task commit:** `cd backend && npx vitest run --reporter=verbose`
- **Per wave merge:** `cd backend && npx vitest run && cd ../frontend && npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `backend/vitest.config.ts` -- Vitest config for backend
- [ ] `backend/src/__tests__/auth.test.ts` -- AUTH requirement tests
- [ ] `backend/src/__tests__/games.test.ts` -- GAME requirement tests
- [ ] `backend/src/__tests__/roster.test.ts` -- ROST requirement tests
- [ ] `backend/src/__tests__/middleware.test.ts` -- Auth guard unit tests
- [ ] `backend/src/__tests__/helpers/setup.ts` -- Test DB setup/teardown helpers
- [ ] Framework install: `cd backend && npm install -D vitest` -- if not in package.json
- [ ] Frontend test setup: `cd frontend && npm install -D vitest @testing-library/svelte`

*(Frontend component tests are secondary priority -- backend integration tests cover the critical business logic for Phase 1)*

## Sources

### Primary (HIGH confidence)
- [Drizzle ORM official docs](https://orm.drizzle.team/docs) -- schema types, identity columns, migrations, relations v2
- [Svelte 5 official docs](https://svelte.dev/docs) -- runes ($state, $derived, $effect), testing guidance
- [SvelteKit official docs](https://svelte.dev/docs/kit/single-page-apps) -- SPA mode, adapter-static, project types
- [Passport.js official docs](https://www.passportjs.org/packages/passport-google-oauth20/) -- Google OAuth2 strategy
- [connect-pg-simple npm](https://www.npmjs.com/package/connect-pg-simple) -- PostgreSQL session store config

### Secondary (MEDIUM confidence)
- [Password Hashing Guide 2025](https://guptadeepak.com/the-complete-guide-to-password-hashing-argon2-vs-bcrypt-vs-scrypt-vs-pbkdf2-2026/) -- Argon2id recommendation verified against OWASP
- [Resend official docs](https://resend.com/nodejs) -- Node.js SDK, transactional email
- [SvelteKit SSE patterns](https://medium.com/version-1/sse-in-sveltekit-5c085b3b61d1) -- Real-time update implementation
- [Drizzle PostgreSQL Best Practices 2025](https://gist.github.com/productdevbook/7c9ce3bbeb96b3fabc3c7c2aa2abc717) -- Schema patterns, identity columns

### Tertiary (LOW confidence)
- Exact latest package versions -- will need `npm info` at install time to pin precise versions

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all libraries verified via official docs, well-established ecosystem
- Architecture: HIGH -- SPA + separate API is a documented SvelteKit pattern; Express integration is straightforward
- Pitfalls: HIGH -- based on well-known patterns (race conditions in roster, OAuth callback mismatches, cookie handling)
- Database schema: MEDIUM -- schema design is sound but may need iteration once implementation starts
- Real-time (SSE): MEDIUM -- SSE is simpler than WebSocket for this use case but implementation details may vary

**Research date:** 2026-03-13
**Valid until:** 2026-04-13 (30 days -- stable stack, no fast-moving dependencies)
