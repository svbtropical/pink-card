# RatingManager Sort & Filter

**Date:** 2026-04-17
**Status:** Design approved, pending implementation plan
**Scope:** Add sort controls and per-dimension threshold filters to `RatingManager.svelte`. Admin-only page (no cross-component impact).

## Context

`RatingManager.svelte` (at `/admin/ratings`) currently shows a searchable list of all players, each row rendering three 1–5 star pickers (Técnica, Físico, Posicionamiento) plus a read-only Global row. The existing name search is fine for finding a specific player, but an admin scanning for "who are my best Técnica players?" or "who's low on Físico?" has no quick way to do it.

## Design

### Two new controls, above the player list

**1. Sort pill bar** (below the search input):

```
[ Nombre ] [ Global ] [ Técnica ] [ Físico ] [ Posicionamiento ]
```

- Exactly one pill is active at a time. Default: **Nombre**.
- Active pill uses the existing green-accent style (`bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400`) to match NavBar active-link treatment.
- Sort directions are fixed per dimension:
  - **Nombre** → `displayName` ascending (A→Z)
  - **Global / Técnica / Físico / Posicionamiento** → that rating descending (top first)
- Ties broken by `displayName` ascending.

**2. Filter button + inline panel**

Filter button sits to the right of the search input, same row:

```
[ Buscar jugador... ]   [ Filtrar (N) ]
```

- The `(N)` suffix is the count of active filters; omitted when 0.
- Clicking toggles an inline panel below the search + sort bar.

The panel has one row per dimension (order: Técnica, Físico, Posicionamiento, Global) plus a clear button:

```
Técnica          [ Ninguno | ≥ | ≤ ]   ★ ★ ★ ★ ☆
Físico           [ Ninguno | ≥ | ≤ ]   ★ ★ ☆ ☆ ☆
Posicionamiento  [ Ninguno | ≥ | ≤ ]   — — — — —
Global           [ Ninguno | ≥ | ≤ ]   — — — — —

                                       [ Limpiar filtros ]
```

- Three-state operator selector per dimension: **Ninguno** (default), **≥**, **≤**.
- When operator is **Ninguno**, the star strip is dimmed and clicks are disabled.
- When operator is **≥** or **≤**, the star strip is active (amber-400 / gray-300). Clicking star N sets that dimension's threshold to N. Default threshold on first activation: 3 (middle).
- Multiple dimensions compose with **AND** (a player passes if every active constraint holds).
- For the **Global** dimension, the integer threshold is compared against the decimal `globalRating` directly (e.g., `Global ≥ 4` passes exactly when `globalRating >= 4.00`; a player at 3.99 does not pass).
- **Limpiar filtros** resets every dimension's operator to **Ninguno**.

### Composition Order

A player is shown in the list if and only if:
1. Search term is empty OR their `displayName` (lowercased) includes the search term, AND
2. All active filters pass (AND across active dimensions).

The resulting set is then ordered by the sort key.

This is a single `$derived` chain: `search → filter → sort`.

### State

All local to `RatingManager.svelte`. No URL params, no persistence.

```ts
type SortKey = 'name' | 'global' | RatingField;
type FilterOp = 'none' | 'gte' | 'lte';

let sortKey = $state<SortKey>('name');
let filtersOpen = $state(false);
let filters = $state<Record<'technique' | 'stamina' | 'positioning' | 'global', { op: FilterOp; value: number }>>({
  technique: { op: 'none', value: 3 },
  stamina: { op: 'none', value: 3 },
  positioning: { op: 'none', value: 3 },
  global: { op: 'none', value: 3 },
});

let activeFilterCount = $derived(
  Object.values(filters).filter(f => f.op !== 'none').length
);
```

`value` persists when the user toggles between **Ninguno** / **≥** / **≤** so they don't have to re-set the number.

### Behavior Details

- Clearing the search input does not close the filter panel or reset filters.
- Toggling a filter's operator to **Ninguno** excludes it from the AND chain but leaves the `value` remembered.
- Changing the sort key preserves the active filter set.
- Empty-result messaging distinguishes three cases:
  - No players at all: "No hay jugadores registrados"
  - Search matches nothing: "No se encontraron jugadores"
  - All players filtered out: "Ningún jugador coincide con los filtros"

## Out of Scope

- Persisting sort/filter choices across page loads or URL params.
- Compound same-dimension filters (e.g., "Técnica between 2 and 4"). A single threshold per dimension is sufficient for the stated use cases.
- Sort direction toggle (e.g., click active pill to reverse). Fixed directions keep the UI simple.
- Filtering by non-rating fields (emailVerified, role, etc.).
- Server-side filtering. All data is already fetched client-side; filtering and sorting are cheap for the expected player count (~20).
