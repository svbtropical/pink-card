# Player Rating System Redesign

**Date:** 2026-04-17
**Status:** Design approved, pending implementation plan
**Scope:** Replace the single 1–3 `tier` with three 1–5 sub-ratings whose average is a computed global rating. Admin-only, never exposed to players.

## Context

The current system stores a single `users.tier` integer (range 1–3, default 2). It's admin-only, hidden from non-admin API responses, and drives balanced team generation via a greedy-by-tier-sum algorithm with a post-pass that spreads tier-1 players across teams.

Before closing the v1.0 milestone, we want finer granularity and a richer mental model for how an admin arrives at a player's overall skill — three independent dimensions averaged into one number.

## Design

### Data Model

**Drop** `users.tier`.

**Add** three columns to `users`, each `integer`, range 1–5, default 3:

| Column | UI label (Spanish) |
|---|---|
| `technique` | Técnica |
| `stamina` | Físico |
| `positioning` | Posicionamiento |

**Global rating** is computed, not stored: `(technique + stamina + positioning) / 3`, returned as a float rounded to 2 decimals in API responses as `globalRating`.

No migration logic — no production data exists yet; the old column is dropped.

### Naming

| Old | New |
|---|---|
| `/api/admin/tiers` | `/api/admin/ratings` |
| `/admin/tiers` (frontend route) | `/admin/ratings` |
| `TierManager.svelte` | `RatingManager.svelte` |
| `tierSchema` (Zod) | `ratingSchema` |
| NavBar "Niveles" link (→ `/admin/tiers`) | NavBar "Valoraciones" link (→ `/admin/ratings`) |

### Backend API

**`GET /api/admin/ratings`** — admin-only. Returns:

```json
[
  {
    "id": 7,
    "displayName": "...",
    "avatarUrl": "...",
    "technique": 4,
    "stamina": 3,
    "positioning": 5,
    "globalRating": 4.00
  }
]
```

**`PUT /api/admin/ratings/:userId`** — admin-only. Accepts a partial body with any subset of `technique`, `stamina`, `positioning`. Zod validates each provided field as `z.number().int().min(1).max(5)`. Body must include at least one of the three fields (empty body rejected). Returns the full updated user with recomputed `globalRating`.

**`POST /api/games/:id/teams`** — unchanged external shape. Internally fetches the three sub-rating columns for confirmed players, computes `globalRating` per player, feeds that into the balancer.

### Leak Prevention

Non-admin API responses must never contain `technique`, `stamina`, `positioning`, or `globalRating`.

- Continue the existing explicit-column-selection pattern in `backend/src/routes/games.ts` (already selects only public columns — no change needed).
- In `backend/src/routes/teams.ts:216`, replace the `{ tier }` admin-only conditional spread with `{ technique, stamina, positioning, globalRating }` when `isAdminUser`.

Test coverage asserts all four fields are absent for non-admin and present for admin.

### Team Balancing Algorithm (`backend/src/services/teams.ts`)

1. Build input: `{ id, technique, stamina, positioning }[]` for confirmed players.
2. Compute `globalRating = (technique + stamina + positioning) / 3` for each.
3. Shuffle (Fisher-Yates).
4. Sort by `globalRating` desc.
5. Greedy assign: each player goes to the team with lower total `globalRating` sum; size is the tiebreaker (unchanged from today).
6. **Remove** the `spreadWeakPlayers` post-pass. On a continuous 1–5 scale the tier-1-cluster pathology doesn't apply; if imbalance shows up in practice we'll add a post-pass back tuned to real data.

Minimum confirmed players (4) and format-derived team sizes unchanged.

### Admin UI (`RatingManager.svelte`)

Route `/admin/ratings`. Searchable list of players; each row:

```
┌─────────────────────────────────────────────────────────────┐
│ [avatar]  Display Name                                      │
│                                                             │
│   Técnica          ★ ★ ★ ★ ☆                               │
│   Físico           ★ ★ ★ ☆ ☆                               │
│   Posicionamiento  ★ ★ ★ ★ ★                               │
│                                                             │
│   Global:          ★ ★ ★ ★◐ ☆   3.67 / 5                   │
└─────────────────────────────────────────────────────────────┘
```

- Three sub-rating rows per player. Each shows a 1–5 clickable star strip (amber when filled, gray when empty — matches existing `TierManager` styling). Clicking star N sets that dimension to N.
- **Optimistic update** on click: local state updates immediately; `PUT /api/admin/ratings/:userId` is called with only the changed field; on error, revert local state (pattern matches today's `TierManager`).
- **Global row** is read-only: fractional-star rendering + numeric `"X.XX / 5"` text. Recomputes locally from the three sub-ratings as the admin clicks — no server round-trip to refresh.
- **Fractional star rendering:** render 5 empty stars as the base layer; overlay 5 filled (gold) stars in an absolutely-positioned container with `width: ${globalRating / 5 * 100}%; overflow: hidden;`. Zero dependencies.
- Search and sort behavior unchanged from current `TierManager`.

### Tests

**`backend/src/routes/__tests__/ratings.test.ts`** (rename of `tiers.test.ts`):

- `GET /api/admin/ratings`: 401 unauthenticated, 403 non-admin, 200 admin.
- `PUT /api/admin/ratings/:userId`:
  - Auth: 401/403/200 gating as above.
  - Validation: accepts integers 1–5 (test samples 1, 3, 5); rejects 0, 6, 3.5, negatives; rejects empty body.
  - Partial update: `PUT { technique: 5 }` changes only `technique`; `stamina` and `positioning` unchanged.
  - Response includes recomputed `globalRating` with 2-decimal precision.
- `GET /api/admin/ratings`: response includes all three sub-ratings plus `globalRating` per user.

**Leak prevention (extend existing tests):**

- `GET /api/games/:id/teams` as non-admin: `technique`, `stamina`, `positioning`, `globalRating` all absent.
- Parallel test: as admin, all four are present.

**Balancer tests (`teams.test.ts`):**

- Update fixtures from `tier: 1|2|3` to `{ technique, stamina, positioning }`.
- Keep existing assertions on min-player-count and team sizes.
- Add: two players with identical `globalRating` but different sub-rating decomposition are treated interchangeably by the balancer.
- Remove any tests targeting `spreadWeakPlayers`.

## Out of Scope

- Weighted global (e.g., technique counts 2x) — deferred; may revisit after real-world use.
- Balancing across each dimension independently — deferred.
- Player-visible ratings, peer rating, auto-derived from stats — not in this change.
- Rounding stars to half-star increments on the global display — deferred; user wants to try fractional first.
