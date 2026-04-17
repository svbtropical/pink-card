# RatingManager Sort & Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add sort controls and per-dimension threshold filters to the existing `RatingManager.svelte` admin page.

**Architecture:** All changes are local to one Svelte 5 component. New runes-state for sort key, filter panel open/closed, and a filter record (one entry per dimension with operator + value). A single `$derived` chain does search → filter → sort in that order. UI adds a sort pill bar below the search input, a Filtrar button next to it, and an inline filter panel that expands below on demand.

**Tech Stack:** Svelte 5 runes (`$state`, `$derived`), Tailwind CSS v4. No new dependencies. No backend changes. No unit tests — this project has no Svelte component test suite; verification is manual in the browser.

**Spec:** [2026-04-17-rating-manager-sort-filter-design.md](../specs/2026-04-17-rating-manager-sort-filter-design.md)

---

## File Map

**Modify:**
- `frontend/src/lib/components/RatingManager.svelte` — add state, update `filtered` derived into a search→filter→sort chain, add sort pill bar, filter button, filter panel, and three-case empty message.

No new files, no file deletions, no dependencies added.

---

## Task 1: Add sort pill bar

Introduces sort state + UI. After this task, the admin can order the list by any dimension.

**Files:**
- Modify: `frontend/src/lib/components/RatingManager.svelte`

- [ ] **Step 1: Add sort state and update the `filtered` derived**

Open `frontend/src/lib/components/RatingManager.svelte`.

In the `<script>` section, find the `dimensions` constant (around line 17). Immediately after it, add:

```ts
  type SortKey = 'name' | 'global' | RatingField;

  let sortKey = $state<SortKey>('name');

  function compareForSort(a: RatingPlayer, b: RatingPlayer): number {
    if (sortKey === 'name') {
      return a.displayName.localeCompare(b.displayName);
    }
    const valueOf = (p: RatingPlayer) =>
      sortKey === 'global' ? p.globalRating : p[sortKey];
    const diff = valueOf(b) - valueOf(a); // descending
    return diff !== 0 ? diff : a.displayName.localeCompare(b.displayName);
  }
```

Now find the existing `filtered` derived (around line 10):

```ts
  let filtered = $derived(
    search.trim()
      ? players.filter(p => p.displayName.toLowerCase().includes(search.toLowerCase()))
      : players
  );
```

Replace it with:

```ts
  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    const searched = term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
    return [...searched].sort(compareForSort);
  });
```

Note: `$derived.by()` is used because the sort needs a callback body. The spread `[...searched]` before sort prevents mutating the source array.

- [ ] **Step 2: Add sort pill bar to the markup**

Still in `RatingManager.svelte`, find the search input block (currently `<div class="mb-4"> ... <input type="text" bind:value={search} ... /> ... </div>`). Immediately after the closing `</div>` of that search block, insert the sort pill bar:

```svelte
  <!-- Sort pills -->
  <div class="mb-4 flex flex-wrap gap-2">
    {#each [
      { key: 'name', label: 'Nombre' },
      { key: 'global', label: 'Global' },
      { key: 'technique', label: 'Técnica' },
      { key: 'stamina', label: 'Físico' },
      { key: 'positioning', label: 'Posicionamiento' },
    ] as { key, label }}
      <button
        type="button"
        onclick={() => sortKey = key as SortKey}
        class="px-3 py-1 rounded-full text-xs font-medium transition-colors {sortKey === key ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'}"
      >
        {label}
      </button>
    {/each}
  </div>
```

- [ ] **Step 3: Smoke-test in browser**

Run both dev servers (if not already running):

```bash
cd backend && npm run dev
# second terminal:
cd frontend && npm run dev
```

Log in as admin, navigate to `/admin/ratings`. Verify:
- Five pills appear below the search input: Nombre, Global, Técnica, Físico, Posicionamiento
- Default active is Nombre; list is ordered alphabetically (A→Z) by display name
- Clicking Global reorders the list by `globalRating` descending (highest first); ties broken by name
- Clicking a sub-rating pill (e.g., Técnica) reorders by that sub-rating descending; ties broken by name
- Clicking Nombre returns to alphabetical

If any of the above fails, fix inline before committing.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/components/RatingManager.svelte
git commit -m "feat(ratings): sort pill bar (name/global/sub-ratings)"
```

---

## Task 2: Add threshold filters

Introduces filter state + UI. Filters compose with search and sort.

**Files:**
- Modify: `frontend/src/lib/components/RatingManager.svelte`

- [ ] **Step 1: Add filter state and helpers**

Open `frontend/src/lib/components/RatingManager.svelte`.

Immediately after the `sortKey` state declaration (added in Task 1), insert:

```ts
  type FilterOp = 'none' | 'gte' | 'lte';
  type FilterKey = 'technique' | 'stamina' | 'positioning' | 'global';

  let filtersOpen = $state(false);
  let filters = $state<Record<FilterKey, { op: FilterOp; value: number }>>({
    technique: { op: 'none', value: 3 },
    stamina: { op: 'none', value: 3 },
    positioning: { op: 'none', value: 3 },
    global: { op: 'none', value: 3 },
  });

  let activeFilterCount = $derived(
    Object.values(filters).filter(f => f.op !== 'none').length
  );

  const filterDimensions: { key: FilterKey; label: string }[] = [
    { key: 'technique', label: 'Técnica' },
    { key: 'stamina', label: 'Físico' },
    { key: 'positioning', label: 'Posicionamiento' },
    { key: 'global', label: 'Global' },
  ];

  function playerValue(p: RatingPlayer, key: FilterKey): number {
    return key === 'global' ? p.globalRating : p[key];
  }

  function passesFilters(p: RatingPlayer): boolean {
    for (const key of Object.keys(filters) as FilterKey[]) {
      const { op, value } = filters[key];
      if (op === 'none') continue;
      const v = playerValue(p, key);
      if (op === 'gte' && !(v >= value)) return false;
      if (op === 'lte' && !(v <= value)) return false;
    }
    return true;
  }

  function setFilterOp(key: FilterKey, op: FilterOp) {
    filters[key] = { ...filters[key], op };
  }

  function setFilterValue(key: FilterKey, value: number) {
    filters[key] = { ...filters[key], value };
  }

  function clearFilters() {
    for (const key of Object.keys(filters) as FilterKey[]) {
      filters[key] = { op: 'none', value: filters[key].value };
    }
  }
```

- [ ] **Step 2: Update the `filtered` derived to include filters**

Find the `filtered` derived (updated in Task 1):

```ts
  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    const searched = term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
    return [...searched].sort(compareForSort);
  });
```

Replace it with:

```ts
  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    const searched = term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
    const passed = searched.filter(passesFilters);
    return [...passed].sort(compareForSort);
  });
```

- [ ] **Step 3: Add Filtrar button next to the search input**

Find the search block (currently a `<div class="mb-4"> ... <input bind:value={search} ... /> ... </div>`). Replace that entire block with:

```svelte
  <!-- Search + Filter toggle -->
  <div class="mb-4 flex gap-2">
    <input
      type="text"
      bind:value={search}
      placeholder="Buscar jugador..."
      class="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
    />
    <button
      type="button"
      onclick={() => filtersOpen = !filtersOpen}
      class="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex-shrink-0 {filtersOpen || activeFilterCount > 0 ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-700' : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600'}"
    >
      Filtrar{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
    </button>
  </div>
```

- [ ] **Step 4: Add the inline filter panel**

Immediately after the sort-pill-bar `</div>` (added in Task 1), insert the filter panel block:

```svelte
  <!-- Filter panel -->
  {#if filtersOpen}
    <div class="mb-4 p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 space-y-2">
      {#each filterDimensions as { key, label }}
        {@const f = filters[key]}
        <div class="flex items-center gap-3 flex-wrap">
          <span class="text-xs text-gray-600 dark:text-gray-400 w-32 flex-shrink-0">{label}</span>
          <div class="inline-flex rounded-md overflow-hidden border border-gray-200 dark:border-gray-700">
            {#each [
              { op: 'none', label: 'Ninguno' },
              { op: 'gte', label: '≥' },
              { op: 'lte', label: '≤' },
            ] as { op, label: opLabel }}
              <button
                type="button"
                onclick={() => setFilterOp(key, op as FilterOp)}
                class="px-2 py-1 text-xs font-medium transition-colors {f.op === op ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
              >
                {opLabel}
              </button>
            {/each}
          </div>
          <div class="flex gap-0.5">
            {#each [1, 2, 3, 4, 5] as star}
              <button
                type="button"
                onclick={() => setFilterValue(key, star)}
                disabled={f.op === 'none'}
                class="p-0.5 transition-colors disabled:cursor-not-allowed"
                aria-label="{label} umbral {star}"
              >
                <svg
                  class="w-5 h-5 {f.op !== 'none' && star <= f.value ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'} {f.op === 'none' ? 'opacity-50' : ''}"
                  fill={f.op !== 'none' && star <= f.value ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  stroke-width="1.5"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                </svg>
              </button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="flex justify-end pt-1">
        <button
          type="button"
          onclick={clearFilters}
          disabled={activeFilterCount === 0}
          class="text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Limpiar filtros
        </button>
      </div>
    </div>
  {/if}
```

- [ ] **Step 5: Smoke-test in browser**

Log in as admin at `/admin/ratings`. Verify:
- The **Filtrar** button appears next to the search input
- Clicking it expands a panel with four rows (Técnica, Físico, Posicionamiento, Global)
- Each row has a three-state toggle (Ninguno / ≥ / ≤) and a 1–5 star strip
- When operator is Ninguno, stars appear dimmed and clicks are disabled
- Selecting `Técnica ≥ 4` hides players whose technique is below 4
- Adding a second constraint (`Físico ≤ 2`) composes with AND — only players matching both remain
- **Limpiar filtros** resets all operators to Ninguno but keeps the chosen values
- The Filtrar button shows a count suffix (e.g., "Filtrar (2)") when filters are active
- Sort pill still works on the filtered set
- Search composes correctly with filter + sort

If any behavior is off, fix before committing.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/components/RatingManager.svelte
git commit -m "feat(ratings): per-dimension threshold filter panel with AND composition"
```

---

## Task 3: Empty-result messaging

Distinguishes three empty-state cases so the admin understands why the list is empty.

**Files:**
- Modify: `frontend/src/lib/components/RatingManager.svelte`

- [ ] **Step 1: Replace the empty-result message**

Open `frontend/src/lib/components/RatingManager.svelte`. Find the empty-state branch (currently a single paragraph):

```svelte
  {:else if filtered.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
      {search.trim() ? 'No se encontraron jugadores' : 'No hay jugadores registrados'}
    </p>
```

Replace it with:

```svelte
  {:else if filtered.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
      {#if players.length === 0}
        No hay jugadores registrados
      {:else if activeFilterCount > 0}
        Ningún jugador coincide con los filtros
      {:else}
        No se encontraron jugadores
      {/if}
    </p>
```

The three branches map to:
- `players.length === 0` — no players exist in the DB at all
- `activeFilterCount > 0` AND list is empty — filters (possibly with search) excluded everyone
- else — search term matched nothing (with no active filters)

- [ ] **Step 2: Smoke-test the three cases**

In the browser at `/admin/ratings`:

1. **Empty DB case:** This may not be reproducible without manually clearing users — skip if so, or simulate by adding a temporary `if (true)` guard in dev. Not critical to verify manually.
2. **Filter-empty case:** Set `Global ≥ 5`. If no player has global = 5.00, the empty-state text should read "Ningún jugador coincide con los filtros".
3. **Search-empty case:** Clear filters. Type a gibberish string in search ("xyzqwerty"). Text should read "No se encontraron jugadores".
4. **Both active case:** Set `Global ≥ 5` AND type "xyzqwerty" — since `activeFilterCount > 0`, the filter message takes precedence ("Ningún jugador coincide con los filtros"). This is acceptable — the filter message is strictly more informative than the generic search message.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/components/RatingManager.svelte
git commit -m "feat(ratings): distinguish empty-state messaging (no players / filters / search)"
```

---

## Done criteria

- Sort pill bar with 5 options (Nombre, Global, Técnica, Físico, Posicionamiento); Nombre ascending default, ratings descending, ties by name
- Filter button with active-count badge; click toggles inline panel
- Filter panel has 4 rows, each with Ninguno/≥/≤ toggle + 1–5 star strip; disabled/dimmed when Ninguno
- `Limpiar filtros` resets operators to Ninguno, preserving remembered values
- Filters compose with AND across dimensions; search + filter + sort compose in that order
- Empty-state message distinguishes no-players / filters-empty / search-empty
- Three commits on `master` (one per task)
- Manual browser smoke test of all five behaviors passes
