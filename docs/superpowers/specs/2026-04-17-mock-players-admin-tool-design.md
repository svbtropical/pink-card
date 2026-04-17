# Mock Players Admin Tool

**Date:** 2026-04-17
**Status:** Design approved, pending implementation plan
**Scope:** Temporary admin-only page for creating mock player accounts and wiping non-admin data. Used for demos and manual UI testing; will be removed before production.

## Context

The admin wants to demo the app to colleagues with realistic-looking player data. Creating accounts through the normal signup flow (email verification, password reset) is too slow for demo prep. The existing DB also contains stale test data that should be wiped before each demo.

This feature is **not** intended to ship to production. It's expected to be removed once the app has real users. Admin-only gating is the only access control — no NODE_ENV flag, no feature flag.

## Design

### New page: `/admin/mock`

Admin-only, linked from the NavBar as **"Jugadores de prueba"** (Test Players). Renders two sections on one page.

**Section 1 — Create player form**

```
┌──────────────────────────────────────────────────────────────┐
│  Crear jugador de prueba                                     │
│                                                              │
│  Nombre:  [ _______________________ ]   [ Crear jugador ]    │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

- Single text input for the player's display name. Enter key submits.
- Empty or whitespace-only name rejected client-side (button disabled).
- On submit, calls `POST /api/admin/mock/player` with `{ displayName }`.
- On success, shows a toast `"Jugador creado: {displayName}"` and clears the input (ready for next entry).
- On error, shows `"No se pudo crear el jugador"`.

**Section 2 — Wipe data card (red-accented)**

```
┌──────────────────────────────────────────────────────────────┐
│  ⚠  Limpiar datos de prueba                                  │
│                                                              │
│  Elimina todos los usuarios (excepto tu cuenta),             │
│  partidos, goles, votos, temporadas, horarios y tokens.      │
│                                                              │
│                                           [ Limpiar todo ]   │
└──────────────────────────────────────────────────────────────┘
```

- Clicking **Limpiar todo** opens a `confirm()` dialog: `"Esta acción no se puede deshacer. ¿Continuar?"`.
- On confirm, calls `POST /api/admin/mock/wipe`.
- On success, shows a toast summarizing what was deleted (e.g., `"Borrado: 12 usuarios, 5 partidos, 30 asignaciones, etc."`). The exact count fields come from the server response.
- On error, shows `"No se pudo limpiar"`.

### NavBar entry

Add **"Jugadores de prueba"** to both desktop and mobile admin-only blocks, using the same active-link treatment as other admin links (`/admin/games`, `/admin/ratings`).

### Backend endpoints

Both under `/api/admin/mock/`, protected by `isAuthenticated` + `isAdmin` middleware (same pattern as existing admin routes).

**`POST /api/admin/mock/player`**

Request body:
```json
{ "displayName": "Diego" }
```

Validation (Zod): `displayName` required, non-empty trimmed string, max 100 chars.

Server logic:
1. Trim the display name.
2. Generate email: `<slug>-<4-char-random>@demo.local` where slug is the name lowercased, ASCII-normalized, non-alphanumeric replaced with `-`, collapsed.
3. Generate a random 32-char password; hash via argon2 (same as normal signup). Nobody will log in as them, but the column is NOT NULL.
4. Insert user with: `displayName`, generated email, `passwordHash`, `emailVerified: true`, `role: 'player'`, default ratings (`technique: 3, stamina: 3, positioning: 3`).
5. Return `201` with the created user's `{ id, displayName, email }`.

**`POST /api/admin/mock/wipe`**

No body.

Server logic (in one DB transaction):
1. Read current admin `req.user.id`.
2. Delete in dependency order (children first): `mvpVotes`, `playerGoals`, `scoreChangeHistory`, `gamePlayers`, `games`, `verificationTokens`, `inviteTokens`, `recurringSchedules`, `seasons`, `users WHERE id != :adminId`.
3. Track per-table counts.
4. Return `200` with `{ usersDeleted, gamesDeleted, gamePlayersDeleted, playerGoalsDeleted, mvpVotesDeleted, seasonsDeleted, inviteTokensDeleted, verificationTokensDeleted, schedulesDeleted, scoreChangesDeleted }`.

### Frontend API client additions

In `frontend/src/lib/api/client.ts`:
- `createMockPlayer(displayName: string)` → POST `/admin/mock/player`
- `wipeMockData()` → POST `/admin/mock/wipe`
- Response types: `MockPlayerCreated { id, displayName, email }`, `WipeResult { usersDeleted: number, ... }`

### Tests (backend)

New test file `backend/src/__tests__/mock-players.test.ts` covers:
- `POST /player` — admin 201, player 403, unauthenticated 401
- `POST /player` — rejects empty/whitespace/over-100-char name (400)
- `POST /player` — created user has `emailVerified: true`, default ratings 3/3/3, role 'player'
- `POST /wipe` — admin 200, player 403, unauthenticated 401
- `POST /wipe` — preserves current admin user (not in `usersDeleted`)
- `POST /wipe` — response includes all the documented count fields

(Proxy-based DB mock pattern, consistent with other tests in this repo.)

### Out of Scope

- No name uniqueness enforcement (two "Diego" records is fine; IDs and emails differ).
- No bulk create (one name at a time).
- No way to set ratings at creation — use the existing `/admin/ratings` UI after creation.
- No way to log in as a mock player (random password hash is intentionally unrecoverable).
- No avatar generation.
- No NODE_ENV or feature-flag gating — admin-only auth is the only guard.
- No undo on wipe.
- Future removal of this tool: code cleanup will be a small PR when it's time; no planning needed now.
