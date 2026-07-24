# Sanctions System — Design Spec

**Date:** 2026-07-24
**Status:** Approved (design), pending implementation plan
**App:** Pink Card (GMadrid Fútbol Sala) — SvelteKit + Express + Drizzle/SQLite

## Purpose

Give admins a way to record disciplinary **sanctions** against players and have the
system **automatically ban** repeat offenders. Serious cases (violence, racism, hate
crimes) can be escalated by an admin to a permanent **expulsion**. Players can see
their own sanctions and ban status.

## Core rules

Three sanction **levels** with point weights (for accumulation + lifetime stats):
**small = 1**, **medium = 3**, **severe = 6**. There are **three kinds of ban**, chosen
by what triggered it:

- **Accumulation ban (small/medium).** Reaching **3 active points** triggers a
  **2-game ban** — the player is barred from their **next 2 games**. So 3 small, or 1
  medium, or any mix summing to ≥ 3 (e.g. 1 small + 1 medium) trigger it. 2 small (= 2)
  does **not**. The 2-game ban lifts automatically once **2 games have been played since
  it started** (a live counter, not a fixed date).
- **Severe ban.** A **severe** sanction (not marked expulsion) triggers a **30-day**
  time-based ban immediately, regardless of accumulated points (severe alone = ban).
  30 days is the fixed minimum; a longer custom duration is out of scope for now.
- **Expulsion (permanent).** A **manual** admin action available only on a **severe**
  sanction: creates a **permanent** ban. The account isn't deleted — the user can still
  log in and see they were expelled and why. An admin can reverse it.

Shared behavior across all three:
- When any ban triggers, the sanctions that caused it are **consumed** (tied to that ban)
  and the **active counter resets to 0**. History is never deleted — lifetime points and
  number-of-times-banned remain visible to admins.
- All weights/thresholds/durations are **constants** so criteria can change later:
  `SMALL=1, MEDIUM=3, SEVERE=6, THRESHOLD=3, GAMES_BAN=2, SEVERE_BAN_DAYS=30`.
- A "game" for the 2-game counter = any team game (training or match) that reaches
  `completed` status after the ban started; cancelled games don't count.

## Data model (2 new Drizzle tables)

### `sanctions` — permanent log, one row per sanction
| column | type | notes |
|---|---|---|
| `id` | int PK | |
| `userId` | int FK users | who was sanctioned |
| `level` | text enum `small`\|`medium`\|`severe` | |
| `points` | int | **stored at issue time** (1/3/6) so changing weights later doesn't rewrite history |
| `reason` | text NOT NULL | required free text |
| `isExpulsion` | bool default false | only meaningful for `severe` |
| `issuedBy` | int FK users | the admin |
| `banId` | int FK bans, nullable | set when this sanction is consumed by a ban |
| `createdAt` | text datetime | |

### `bans` — log, one row per ban
| column | type | notes |
|---|---|---|
| `id` | int PK | |
| `userId` | int FK users | |
| `type` | text enum `games`\|`time`\|`permanent` | how the ban ends |
| `reason` | text | expulsion/severe = admin's reason; accumulation = system summary |
| `startAt` | text datetime | ban start; the 2-game counter counts games completed at/after this |
| `gamesRequired` | int, nullable | `games` bans only (= 2). null for time/permanent |
| `endAt` | text datetime, nullable | `time` bans only (= start + 30 days). null for games/permanent |
| `liftedAt` | text datetime, nullable | set on early lift / reversal |
| `liftedBy` | int FK users, nullable | admin who lifted |
| `createdBy` | int FK users, nullable | admin for severe/expulsion; null = system accumulation ban |
| `createdAt` | text datetime | |

**Active-ban test** (per type, and only if `liftedAt IS NULL`):
- `permanent` → always active.
- `time` → `now < endAt`.
- `games` → `count(games where status='completed' AND date >= startAt) < gamesRequired`.

## Points & lifecycle — `sanctionsService`

A dedicated backend service module owns all the logic (unit-testable in isolation).

**`issueSanction({ userId, level, reason, isExpulsion, issuedBy })`** — resolve the ban in
priority order:
1. Insert the sanction with `points` from the weight map (small=1, medium=3, severe=6).
2. If `level === 'severe' && isExpulsion` → create a **permanent** ban (`type='permanent'`,
   `endAt=null`, `gamesRequired=null`, `createdBy=issuedBy`, reason = sanction reason).
3. Else if `level === 'severe'` → create a **time** ban (`type='time'`,
   `startAt=now`, `endAt=now+SEVERE_BAN_DAYS`, `gamesRequired=null`, `createdBy=issuedBy`).
   Severe alone = ban, independent of accumulated points.
4. Else (small/medium) recompute **active points** = sum of `points` for the user's
   sanctions where `banId IS NULL`. If `>= THRESHOLD (3)` → create a **games** ban
   (`type='games'`, `startAt=now`, `gamesRequired=GAMES_BAN (2)`, `endAt=null`,
   `createdBy=null`).
5. On any new ban: **consume** all currently-active sanctions (set their `banId`), then run
   **enforcement side-effects** (drop-from-upcoming-games; see below).

**`getStatus(userId)`** → `{ activePoints, isBanned, isExpelled, currentBan }` using the
per-type active-ban test above. `isExpelled` = an active `permanent` ban. If multiple bans
are active, `currentBan` = the most restrictive (permanent > time > games). For display,
the service also exposes `gamesRemaining` for a `games` ban (= `gamesRequired − completedSince`).

**Admin ops:** `deleteSanction(id)` (only if `banId IS NULL`), `liftBan(id, adminId)`
(sets `liftedAt`/`liftedBy`; reverses expulsion too).

**Stats:** lifetime points = sum of all sanction points; times banned = `count(bans)`.

## Enforcement

- **Roster join** (`roster.ts` join/confirm): before adding a user, call
  `getStatus`; if banned/expelled → **403** with `{ message, banType, bannedUntil?, gamesRemaining? }`.
- **On new ban creation:** remove the user's `game_players` rows for **upcoming** games
  (status `upcoming`), and for each freed confirmed spot run the existing waitlist
  auto-promotion path. (Reuse the leave logic already in `roster.ts`.)
- **Auth unaffected** — banned and expelled users can still log in.

## API

Player:
- `GET /api/sanctions/me` → own sanctions + `getStatus` (auth).

Admin (`isAdmin`):
- `GET /api/admin/sanctions/overview` → players with active points + status badge.
- `GET /api/admin/sanctions/user/:id` → one player's full sanction + ban history.
- `POST /api/admin/sanctions/user/:id` → issue `{ level, reason, isExpulsion }`.
- `DELETE /api/admin/sanctions/:id` → delete an unconsumed sanction.
- `POST /api/admin/bans/:id/lift` → lift ban / reverse expulsion.

## Admin UI — new `/admin/sanctions` page

Mirrors the existing ratings admin (searchable player list). Each row: name,
**active points (e.g. 2/3)**, **status badge** by ban type:
`OK` / `Baneado: N partidos` (games) / `Baneado hasta DD/MM` (severe/time) / `Expulsado`.
Selecting a player shows their sanction history + ban history and a **form to issue a
sanction** (level select, required reason, an **"Expulsión"** checkbox shown only for
`severe`). Actions: **lift ban / reverse expulsion**, **delete** an unconsumed sanction.
Add a **"Sanciones"** item to the admin nav (desktop + mobile).

## User UI

- **Settings → "Mis sanciones"** section: active points (x/3), list of own sanctions
  (level, reason, date), current status.
- **Ban banner** on the games page when actively banned/expelled: reason + the lift
  condition (`N partidos restantes` for a games ban, `hasta DD/MM` for a severe ban,
  `permanente` for expulsion); join is blocked server-side while banned.

## Testing (vitest)

- Logic unit tests (`sanctionsLogic`): weights/threshold; single-level triggers (3 small /
  1 medium); mix (1 small + 1 medium = 4 → ban); below threshold (2 small = 2 → no ban).
- Service integration tests: accumulation → **games** ban (gamesRequired=2);
  games ban **lifts after 2 games complete** since it started; severe → **30-day time**
  ban; severe + expulsion → **permanent** ban; consume/reset (a fresh 3 pts bans again);
  lift-early clears status; `deleteSanction` blocked on consumed rows.
- Enforcement test: banned user gets 403 on join and is dropped from an upcoming game
  (waitlist promotes).

## Decisions / defaults

- Reason is **required**.
- **No email** notification on sanction/ban for the first version (can add later via the
  existing notifications service).
- Admins **can** sanction anyone, including other admins.
- Consumed sanctions are **locked** (historical); only active (unconsumed) sanctions can
  be deleted.
- Ban duration and point weights are **constants**, changeable later.

## Out of scope (for now)

- Email/push notifications on sanction or ban.
- Appeals workflow.
- Configurable-per-team thresholds (constants only).
- Automatic time-decay of old sanctions (they persist until consumed by a ban).
