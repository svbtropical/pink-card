# Stack Research

**Domain:** Team management / sports coordination platform (futsal)
**Researched:** 2026-03-13
**Confidence:** MEDIUM (versions based on training data up to May 2025; could not verify latest releases via npm or web -- verify versions before installing)

## Important Note on Versions

WebSearch, WebFetch, and Bash were unavailable during this research. All version numbers are based on training data (cutoff: May 2025). Before running `npm install`, verify latest stable versions with `npm view <package> version`. The recommendations themselves (which libraries to use and why) are HIGH confidence; exact version numbers are MEDIUM confidence.

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Svelte 5 | ^5.0 | Frontend framework | Already decided. Svelte 5 runes ($state, $derived, $effect) are a cleaner reactivity model than Svelte 4 stores. Compiles to minimal JS -- great for a small app that should feel snappy. |
| SvelteKit | ^2.0 | Frontend meta-framework | SvelteKit is the official way to build Svelte apps. Provides routing, SSR, form actions, and a dev server. Even though the backend is Express, SvelteKit handles the frontend build, routing, and can proxy API calls during dev. |
| Express.js | ^4.21 | REST API server | Already decided. Express 5 was released as stable in late 2024 but ecosystem adoption is still catching up. Use Express 4.x for now -- mature, every middleware works, and migration to 5 is straightforward later. |
| PostgreSQL | 16+ | Relational database | Already decided. Perfect for structured data: game records, player stats, rankings, roster management. Excellent JSON support if needed. |
| Node.js | ^20 LTS or ^22 LTS | Runtime | Node 20 is LTS through April 2026. Node 22 entered LTS in Oct 2024. Either works; 22 brings better performance and native fetch. |

### Database & ORM

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Drizzle ORM | ^0.36 | SQL query builder / ORM | Type-safe SQL that stays close to SQL. Lightweight, fast, no code generation step (unlike Prisma). Schema defined in TypeScript. Perfect for this project's complexity level -- you get type safety without Prisma's heavy runtime. |
| drizzle-kit | ^0.28 | Database migrations | Companion tool for Drizzle. Generates SQL migrations from schema changes. `drizzle-kit push` for dev, `drizzle-kit generate` + `drizzle-kit migrate` for production. |
| postgres (porsager/postgres) | ^3.4 | PostgreSQL driver | The fastest pure-JS PostgreSQL driver for Node.js. Drizzle supports it natively. Alternatively use `pg` (node-postgres) if you prefer the more established option. |

### Authentication

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Passport.js | ^0.7 | Auth middleware for Express | Battle-tested auth middleware. Handles session management and strategy pattern for OAuth providers. |
| passport-google-oauth20 | ^2.0 | Google OAuth2 strategy | Standard Passport strategy for Google login. Well-documented, widely used. |
| express-session | ^1.18 | Session management | Server-side sessions stored in PostgreSQL. Simpler than JWT for a small team app where you control the server. |
| connect-pg-simple | ^10.0 | Session store | Stores Express sessions in PostgreSQL. No extra infrastructure (no Redis needed for a small-user app). |

### Email

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Resend | ^4.0 | Transactional email API | Modern email API with excellent DX. Free tier (100 emails/day) is more than enough for a futsal group of ~20 people. Simple API: one function call to send. Better DX than SendGrid or Nodemailer+SMTP. |

### Validation

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Zod | ^3.23 | Schema validation | Type-safe validation for API request bodies, form data, and environment variables. Works seamlessly with TypeScript -- infer types from schemas. Industry standard. |

### Scheduling

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| node-cron | ^3.0 | Cron job scheduling | For auto-creating recurring game calls (e.g., "create Thursday training call every Wednesday morning"). Lightweight, in-process. Sufficient for a single-server deployment. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| cors | ^2.8 | CORS middleware | Always -- SvelteKit dev server and Express API will be on different ports during development. |
| helmet | ^8.0 | Security headers | Always -- sets secure HTTP headers with zero config. |
| compression | ^1.7 | Response compression | Always -- gzip responses for faster loads. |
| morgan | ^1.10 | HTTP request logging | Development and production -- structured request logs. |
| dotenv | ^16.4 | Environment variables | Always -- load .env files for local development. |
| date-fns | ^4.1 | Date manipulation | For scheduling logic, game time formatting, relative dates ("in 2 hours"). Lighter than dayjs for tree-shaking. |
| nanoid | ^5.0 | ID generation | For public-facing IDs (invite links, share URLs). Shorter and URL-safe compared to UUIDs. |

### Frontend-Specific (SvelteKit)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @sveltejs/adapter-static | ^3.0 | Static adapter | If deploying SvelteKit as a static SPA with Express as the API. Alternative: adapter-node if you want SvelteKit SSR. |
| @sveltejs/adapter-node | ^5.0 | Node adapter | If you want SvelteKit to do SSR. Could serve both SvelteKit and Express from one process. |
| tailwindcss | ^4.0 | Utility CSS | Rapid UI development. Tailwind v4 uses CSS-based config (no tailwind.config.js). Perfect for a small app where custom design system is overkill. |
| bits-ui | ^1.0 | Headless Svelte components | Accessible, unstyled component primitives (modals, dropdowns, tabs). Svelte 5 compatible. Style with Tailwind. |
| formsnap | ^2.0 | Svelte form handling | Type-safe form handling for Svelte 5 with Zod validation integration. |
| svelte-sonner | ^0.3 | Toast notifications | Clean toast notifications ("You joined the game", "Roster is full"). Svelte port of the popular Sonner library. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| TypeScript | ^5.5 | Type safety across frontend and backend | Non-negotiable for any project. Catches bugs at compile time. |
| Vite | ^6.0 | Build tool / dev server | Bundled with SvelteKit. Fast HMR, ESM-native. |
| ESLint | ^9.0 | Linting | Flat config format (eslint.config.js). Use @eslint/js + typescript-eslint + eslint-plugin-svelte. |
| Prettier | ^3.3 | Code formatting | With prettier-plugin-svelte for .svelte files. |
| Vitest | ^2.0 | Unit/integration testing | Vite-native test runner. Fast, compatible with SvelteKit. |
| Playwright | ^1.48 | E2E testing | For testing game join flows, OAuth flows, etc. |
| tsx | ^4.19 | Run TypeScript directly | For running backend scripts, seeds, migrations without a compile step. |

## Project Architecture Decision: SvelteKit + Express

The user specified Svelte 5 (frontend) + Express.js (backend). There are two viable architectures:

### Option A: SvelteKit as SPA + Separate Express API (RECOMMENDED)

- SvelteKit builds to static files (`adapter-static`)
- Express serves the API at `/api/*`
- In production, Express also serves the built SvelteKit static files
- In development, SvelteKit dev server proxies `/api` to Express

**Why this approach:** Clean separation of concerns. The frontend is a static asset. The backend is a pure API. Simple deployment -- one Node.js process serves everything. Easy to reason about.

### Option B: SvelteKit SSR + Express API

- SvelteKit uses `adapter-node` for SSR
- Two Node.js processes (SvelteKit server + Express API)
- More complex deployment

**Why NOT this approach:** SSR adds complexity with no benefit here. This is a small team management app -- there is no SEO need (it is behind login), no public pages that need server rendering. SPA is simpler and sufficient.

## Installation

```bash
# Frontend (SvelteKit project)
npm create svelte@latest frontend
cd frontend
npm install tailwindcss bits-ui formsnap svelte-sonner date-fns zod

# Backend
mkdir backend && cd backend
npm init -y
npm install express cors helmet compression morgan express-session connect-pg-simple passport passport-google-oauth20 drizzle-orm postgres resend zod node-cron nanoid dotenv

# Backend dev dependencies
npm install -D typescript @types/express @types/cors @types/compression @types/morgan @types/express-session @types/passport @types/passport-google-oauth20 tsx vitest drizzle-kit @types/node
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Drizzle ORM | Prisma | If you prefer a more opinionated ORM with a GUI (Prisma Studio). Prisma has a heavier runtime and requires a generate step, but has better docs and larger community. |
| Drizzle ORM | Kysely | If you want a pure query builder with zero ORM abstractions. Kysely is more verbose but gives complete SQL control. Good if you hate ORMs. |
| Passport.js | arctic + oslo (Lucia auth ecosystem) | If you want a more modern, lighter auth approach. Lucia was deprecated in favor of rolling your own with arctic (OAuth) + oslo (crypto). More control, less magic, but more code to write. |
| Resend | Nodemailer + SMTP | If you already have an SMTP server or want to use Gmail SMTP for zero cost. Nodemailer is more flexible but requires SMTP config. Resend is simpler DX. |
| Resend | SendGrid | If you need higher volume (SendGrid free tier: 100 emails/day). For a 20-person futsal group, volume is not a concern. SendGrid's API is more verbose. |
| express-session + connect-pg-simple | Redis sessions | If the app scales beyond ~100 concurrent users. PostgreSQL sessions are fine for small scale. Redis is faster but adds infrastructure. |
| node-cron | BullMQ + Redis | If you need persistent job queues, retry logic, or distributed scheduling. Overkill for "create a game call once a day." |
| Tailwind CSS | Open Props / vanilla CSS | If you want CSS custom properties instead of utility classes. Tailwind is faster for prototyping. |
| adapter-static (SPA) | adapter-node (SSR) | If you later add public-facing pages (league standings, public team page) that need SEO. Currently everything is behind auth, so SSR adds no value. |
| bits-ui | shadcn-svelte | shadcn-svelte provides pre-styled components (built on bits-ui + Tailwind). Use it if you want a full design system out of the box rather than building your own styles. Both are Svelte 5 compatible. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Sequelize | Heavy, slow, poor TypeScript support, aging API design. Drizzle is lighter and more type-safe. | Drizzle ORM |
| TypeORM | Buggy, inconsistent behavior, poor maintenance track record. Known for subtle data bugs. | Drizzle ORM |
| Moment.js | Deprecated by its own maintainers. Huge bundle size (330KB). | date-fns |
| Express 5.x (for now) | Released stable but ecosystem middleware compatibility is still catching up. Some popular middleware may not fully support it yet. | Express 4.x (migrate to 5 later) |
| JWT for sessions | JWTs add complexity (refresh tokens, token revocation, storage decisions) for zero benefit in a server-rendered app with a single backend. Sessions are simpler and more secure for this use case. | express-session + connect-pg-simple |
| Firebase Auth | Vendor lock-in, unnecessary complexity for a single OAuth provider. Google OAuth2 directly via Passport is simpler and free. | Passport + passport-google-oauth20 |
| Socket.io | Real-time is out of scope. No chat, no live updates needed. Polling or simple refetch on navigation is sufficient for roster updates. | Standard HTTP requests |
| Mongoose / MongoDB | This is relational data (players, games, stats, votes). PostgreSQL with proper foreign keys and joins is the correct choice. NoSQL would make rankings and stats queries painful. | PostgreSQL + Drizzle |

## Stack Patterns

**For the recurring schedule feature:**
- Use `node-cron` to run a job at a fixed time (e.g., 8:00 AM)
- Job checks which recurring schedules exist and creates game calls for the next day
- Because the user base is tiny, a single in-process cron job is sufficient -- no need for a separate worker process or job queue

**For the email notification feature:**
- Use Resend's simple `send()` API
- Trigger emails in the Express route handlers when roster count crosses the minimum threshold
- No need for an email queue -- send synchronously (or fire-and-forget with `.catch()`) since volume is <10 emails per game

**For the balanced team generator (hidden tiers):**
- Store tier data in a separate `player_tiers` table with admin-only API access
- Never expose tier data in any player-facing API response
- The team generation algorithm runs server-side only, returns only team assignments (not tier info)

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| Svelte 5 | SvelteKit 2.x | SvelteKit 2 supports both Svelte 4 and 5. Use Svelte 5 runes mode. |
| Drizzle ORM | postgres (porsager) ^3.x | Use `drizzle-orm/postgres-js` adapter. |
| Drizzle ORM | pg (node-postgres) ^8.x | Use `drizzle-orm/node-postgres` adapter. Either driver works. |
| Tailwind CSS v4 | SvelteKit 2.x + Vite 6.x | Tailwind v4 uses Vite plugin directly. No PostCSS config needed. |
| bits-ui ^1.0 | Svelte 5 only | bits-ui v1 requires Svelte 5. Older versions for Svelte 4. |
| formsnap ^2.0 | Svelte 5 + Zod | Requires sveltekit-superforms under the hood. |
| Passport 0.7 | Express 4.x | Passport works with Express 4 and 5. |

## Monorepo vs Separate Directories

**Recommendation: Single repo, two top-level directories (`frontend/` and `backend/`)**

This is a small project with one developer. A full monorepo tool (Turborepo, Nx) is overkill. Use:
- `/frontend` -- SvelteKit app
- `/backend` -- Express API
- `/shared` -- Shared TypeScript types (API request/response shapes, Zod schemas)
- Root `package.json` with npm workspaces for shared types

Alternatively, a flat structure with a single `package.json` works too, but separating frontend/backend makes deployment clearer.

## Sources

- Training data (May 2025 cutoff) -- MEDIUM confidence on versions
- Svelte 5 runes API, SvelteKit 2 architecture -- HIGH confidence (well-established before cutoff)
- Drizzle ORM API and adapter patterns -- HIGH confidence (widely documented)
- Passport.js Google OAuth2 flow -- HIGH confidence (stable for years)
- Express 4 vs 5 status -- MEDIUM confidence (Express 5 was newly stable near cutoff; ecosystem adoption status may have changed)
- Tailwind v4 -- MEDIUM confidence (was released near cutoff, verify current plugin setup)

**Action required:** Run `npm view <package> version` for all packages before installing to confirm latest stable versions.

---
*Stack research for: Futsal team management platform (Partio a do Gole)*
*Researched: 2026-03-13*
