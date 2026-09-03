# Players Tab — Design

**Date:** 2026-09-03
**Status:** Awaiting review
**Supersedes:** the `/admin/users` ("Administradores") page added in `feat/owner-role`

## Problem

Player information is scattered and mis-gated:

- **Sanciones** is an admin-only tab at `/admin/sanctions` — a single 353-line page that
  manages every player's sanctions and bans in one bulk view.
- Per-player stats exist only as leaderboards on the rankings page. There is no way to
  look at one player.
- Granting admin lives on its own page, `/admin/users`, disconnected from the person it
  concerns.

There is no concept of "a player" as a place in the app.

## Goal

Replace the **Sanciones** tab with a **Jugadores** tab visible to everyone. Clicking a
player opens their page, which shows progressively more depending on who is looking.

## Permission Tiers

The player detail page has exactly three tiers:

| Tier | Sees |
|---|---|
| Any verified user | Games played, goals, MVPs, with a season selector |
| Admin | The above, plus that player's sanctions and bans (read and write) |
| Owner | The above, plus Promote to admin / Revoke admin |

**Ratings (technique, stamina, positioning) never appear on this page**, for any tier.
They stay on `/admin/ratings`, which remains the single place to view and edit them.

Promotion stays **owner-only**, as decided in `feat/owner-role`: admins can see ratings,
so allowing an admin to create admins would let ratings access widen without the owner.

## Backend

### `services/playerStats.ts` (new)

Extracts the three aggregations currently inlined in `routes/rankings.ts`:

```
playerTotals({ userId?, season }) -> { gamesPlayed, goals, mvps }
```

`rankings.ts` is 231 lines in which each metric is written twice — once for the
season-filtered branch and once for the unfiltered branch. The extraction collapses that
duplication and gives the new per-player endpoint the same code path, so a player's
profile can never disagree with the leaderboard.

`GET /api/rankings` is refactored onto this service. Its response shape does not change.

### Endpoints

| Endpoint | Guard | Purpose |
|---|---|---|
| `GET /api/players` | `isAuthenticated`, `isVerified` | id, displayName, avatarUrl for the list |
| `GET /api/players/:id/stats?season=` | `isAuthenticated`, `isVerified` | one player's totals |

Sanctions need **no new endpoints**: `/sanctions/admin/user/:userId` already reads and
writes per-user sanctions and is already admin-gated.

Promotion needs no new endpoints: `POST /api/admin/promote/:userId` and
`POST /api/admin/demote/:userId` already exist behind `isOwner`.

`GET /api/admin/users` is kept, but note the asymmetry it creates: the player list is
public while role is owner-only information. The list page therefore loads
`GET /api/players` for everyone, and additionally loads `GET /api/admin/users` only when
the viewer is the owner, merging role in client-side. Roles are never sent to non-owners.

## Frontend

### Routes

- `/players` — the list. Search by name. Public to verified users.
- `/players/[id]` — the detail page, three tiers as above.

Route paths stay English (matching `games`, `settings`, `login`); the nav label is
Spanish (**Jugadores**), matching the rest of the UI.

### Component extraction

The sanctions UI is currently inline in `/admin/sanctions/+page.svelte`. It is extracted
into `lib/components/SanctionManager.svelte`, scoped to one player, and hosted by the
player detail page. This extraction is what makes deleting the old page a move rather
than a rewrite.

### Removals

- `/admin/sanctions/+page.svelte` and its NavBar entry
- `/admin/users/+page.svelte` and its NavBar entry (its controls move to the player page)

### Ban visibility

Sanctions are admin-only, so the "banned" badge in the player list renders **only for
admins**. This preserves the at-a-glance view of who is banned that deleting
`/admin/sanctions` would otherwise cost, without leaking sanction state to players.

The badge data comes from the existing admin-gated `GET /sanctions/admin/overview`, which
already returns per-player sanction and ban state. Like the role merge above, the list
page requests it only when the viewer is an admin.

## Empty State

No matches have been played in production yet, so every player's stats are empty at
launch. The public tier therefore ships showing nothing, and the empty state is the first
thing most users will see rather than an edge case.

The stats section renders a single explanatory line ("aún no hay partidos jugados") when a
player has no completed games, not a grid of zeros. The season selector is hidden entirely
when no season has any completed games, since selecting between empty seasons is noise.

The admin and owner tiers are useful immediately, which is why the page is still worth
building now: sanctions and promotion carry it until match data exists.

## Data Safety

This work performs no destructive database operations.

- No migration is generated; `drizzle-kit generate` reports no schema change.
- The only write to `users` in the whole design is `make-owner` setting `role` and
  `emailVerified` on one row.
- Removing `/admin/sanctions` and `/admin/users` deletes frontend page files only.
- `services/playerStats.ts` and both new endpoints are read-only.

User accounts are never deleted, merged, or rewritten.

## Testing

The existing `rankings.test.ts` mocks the database **by response order**, so its 6 tests
assert wiring, not SQL correctness. A refactor that subtly changed an aggregation would
pass them.

Because production has no match data yet, this is the lowest-risk moment to do the
extraction: a subtle aggregation error corrupts nothing and no one is reading the
leaderboards. It also means fixtures are the *only* source of truth for correctness --
there is no real data to sanity-check the numbers against.

Therefore `services/playerStats.ts` is tested against a **real in-memory SQLite database**
(`file::memory:` via `@libsql/client`) seeded with known fixtures. This is the first test
in the repo that verifies the stats maths rather than the call sequence, and it is what
makes refactoring `rankings.ts` safe.

Additionally:

- Permission tests per tier on `/players/:id` data: a player sees no sanctions, an admin
  sees sanctions, only an owner gets the promote controls.
- `GET /api/rankings` keeps its existing tests, green and unchanged, proving the refactor
  preserved behaviour.

## Sequencing

1. Merge `feat/owner-role` first. The `isOwner` middleware, the promote/demote endpoints
   and `make-owner.ts` are the foundation this design depends on, and merging leaves a
   working way to grant admin while this larger piece is built.
2. Build the player pages.
3. Delete `/admin/users` and `/admin/sanctions` as the final step, once their
   replacements work.

## Out of Scope

- Rating display or editing on the player page
- Match history on the profile (totals plus season filter only)
- Any change to who can see ratings
