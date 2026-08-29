# Next Recurring Game Preview

**Date:** 2026-08-29
**Status:** Approved, ready for planning

## Problem

Recurring trainings only become visible in the app the day before, when the
scheduler materialises them into a real `games` row. Until that moment the
`Próximos` tab can be completely empty even though everyone knows there's a
training on Tuesday. Players have no in-app answer to "when is the next one?"

Two smaller problems fall out of the same code:

1. The scheduler opens the game when the hourly tick first sees `UTC hour >= 9`.
   That is **10:00 Madrid in winter and 11:00 in summer** — the opening hour
   silently moves twice a year.
2. `getNextDayOfWeek` does its day arithmetic in UTC and is private to
   `scheduler.ts`, so nothing else can ask "when is the next training?" without
   reimplementing it.

## Goal

Always show the next occurrence of every active recurring schedule in the
`Próximos` tab — as a real joinable card once it exists, and as an inert,
visually-disabled preview card before that. There is never a moment where the
next training is invisible, and never a moment where it appears twice.

## Non-goals

- Making the opening offset configurable per schedule in the admin UI. The
  opening time becomes a single constant (`11:00` Madrid). A per-schedule knob
  is a plausible later addition but is not built here.
- Previewing more than one occurrence per schedule.
- Any change to how players join, to the waitlist, or to notifications.

## Design

### 1. `scheduleOccurrence` — one owner for the calendar question

New module `backend/src/services/scheduleOccurrence.ts`. It is pure: `now` is a
parameter, never read from the clock, so it is directly testable.

```ts
export const OPEN_HOUR = 11;  // 11:00 in APP_TIMEZONE, the day before the game

export interface Occurrence {
  gameDate: Date;   // the kickoff instant (UTC)
  opensAt: Date;    // when the game becomes joinable (UTC)
}

export function nextOccurrence(
  schedule: { dayOfWeek: number; time: string },
  now: Date,
): Occurrence;
```

Rules:

- "Next occurrence" is the next `dayOfWeek` **strictly after today**, where
  "today" is evaluated in `APP_TIMEZONE` (`Europe/Madrid`), not UTC. If today is
  that weekday, it rolls to next week. This preserves the current
  `getNextDayOfWeek` semantics while fixing the late-evening UTC/Madrid date
  skew.
- `gameDate` = the schedule's `time` (`"HH:mm"`, a Madrid wall-clock time)
  on that day, converted with the existing `zonedWallClockToUtc`.
- `opensAt` = `OPEN_HOUR:00` Madrid on the **day before** `gameDate`, converted
  the same way. Being DST-aware, this is 09:00 UTC in summer (CEST, +2) and
  10:00 UTC in winter (CET, +1) — i.e. 11:00 Madrid year-round.

Two consumers call this module and therefore cannot disagree:

**`scheduler.ts`** drops its private `getNextDayOfWeek` and its
`currentHourUTC < 9` early return. The creation gate becomes `now >= opensAt`.
The existing per-schedule error isolation, the idempotency check, and the
notification call are unchanged.

**`GET /api/schedule/next`** (new) returns the preview data.

### 2. The endpoint

`GET /api/schedule/next`, in `backend/src/routes/schedule.ts`, using the same
auth as the existing `GET /api/schedule` (any authenticated user; not admin).

Returns an array with **at most one entry per active schedule**:

```ts
[{
  scheduleId: number;
  gameDate: string;    // ISO
  opensAt: string;     // ISO
  location: string;
  format: '5v5' | '7v7' | '11v11';
  category: 'training';
}]
```

Inactive schedules are excluded. An occurrence is **omitted entirely** if its
game already exists — determined by the same existence check the scheduler uses
(matching `location` + `format` + `category = 'training'`, with the game's date
falling inside the game day). This is what guarantees exactly one card.

Rejected alternative: returning these as "virtual games" from `GET /api/games`.
That forces a null `id` into the `Game` type, and every consumer — the store,
`GameCard`, the `/games/[id]` link — would need to guard against a game that
cannot be navigated to. A separate endpoint keeps the `Game` contract clean.

Rejected alternative: computing the occurrence in the frontend from the existing
`GET /api/schedule`. The browser's timezone is not necessarily Madrid, so a
player whose phone is set to another zone would be shown a different day and
time from the one the server actually schedules.

### 3. Lifecycle

`Próximos` is `status = 'upcoming' AND date > now`, so a game leaves the list the
instant kickoff passes. For a Tuesday 20:45 training:

| When | What the player sees |
|---|---|
| Tue 21:00 → Mon 11:00 | greyed preview: *Martes 2 sep · Se abre el lunes a las 11:00* |
| Mon 11:00 (scheduler fires) | real joinable `GameCard`; that training's preview gone |
| Tue 00:00 → Tue 20:45 | the joinable card for tonight, **plus** a greyed preview for next Tuesday |
| Tue 20:45 passes | tonight's game drops out of `Próximos`; next Tuesday's preview remains |

Never both, never neither — **for a given occurrence**. `nextOccurrence` rolls over
at midnight Madrid on game day, not at kickoff, so during game day the tab shows
tonight's real card alongside a preview of the *following* week. Those are two
different occurrences with two different dates, so the invariant holds: no single
training is ever represented twice, and none is ever invisible.

### 4. Frontend

New component `frontend/src/lib/components/NextGamePreview.svelte`. It mirrors
`GameCard`'s header layout — date, location, and the format + `Entrenamiento`
badges — but is deliberately inert:

- muted text, dashed border
- **not** an `<a>`; no `href`, no hover state, no `cursor-pointer`
- no progress bar, no avatars, no join button

Its distinguishing element is a single muted line stating when it opens,
formatted relative to today:

| Condition | Copy |
|---|---|
| `opensAt` is today | `Se abre hoy a las 11:00` |
| `opensAt` is tomorrow | `Se abre mañana a las 11:00` |
| further out | `Se abre el lunes a las 11:00` |
| `opensAt` already passed | `Se abre en breve` |

The last row covers the Pi rebooting or the scheduler not yet having ticked; the
card must never claim an opening time that is in the past.

Wiring:

- `api.getNextScheduled()` added to `frontend/src/lib/api/client.ts`.
- `games/+page.svelte` renders the previews in the `Próximos` tab, below the
  real games, ordered by `gameDate`.
- The empty state must be corrected: it currently fires on
  `gamesStore.games.length === 0` and would print *"No hay partidos próximos"*
  above a preview card. It must only show when there are no real games **and**
  no previews.
- A failed preview fetch is non-fatal — the previews are simply not rendered.
  It must never block or error the real games list.

## Testing

`scheduleOccurrence` is pure, so it is unit-tested directly, alongside the
existing `timezone.test.ts`:

- next occurrence lands on the requested weekday
- today being the game weekday rolls to next week, not today
- `opensAt` is 11:00 Madrid in summer (09:00 UTC) **and** in winter (10:00 UTC)
- `opensAt` is exactly one day before `gameDate` in Madrid wall-clock terms,
  including across a DST boundary

The endpoint is covered for: inactive schedules excluded, and an occurrence
whose game already exists omitted.

### Pre-existing failures

`scheduler.test.ts` has **3 failing tests on `main` before this work starts**
(`roster.test.ts` has 4 more, unrelated). `scheduler.ts` is being refactored
here, so the baseline must be captured before changing anything and compared
after — the goal is that the same 3 fail for the same reasons, and any new
failure is genuinely ours. Where those tests assert the old `UTC hour >= 9`
gate, they need updating to the new `opensAt` gate as part of this work.

## Out of scope / follow-ups

- Per-schedule configurable opening time in the admin UI.
- Showing more than one future occurrence.
- Surfacing previews anywhere other than the `Próximos` tab.
