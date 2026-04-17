<script lang="ts">
  import { api, type RatingPlayer, type RatingField } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let players = $state<RatingPlayer[]>([]);
  let loading = $state(true);
  let search = $state('');

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    const searched = term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
    const passed = searched.filter(passesFilters);
    return [...passed].sort(compareForSort);
  });

  const dimensions: { field: RatingField; label: string }[] = [
    { field: 'technique', label: 'Técnica' },
    { field: 'stamina', label: 'Físico' },
    { field: 'positioning', label: 'Posicionamiento' },
  ];

  type SortKey = 'name' | 'global' | RatingField;

  let sortKey = $state<SortKey>('name');

  function compareForSort(a: RatingPlayer, b: RatingPlayer): number {
    if (sortKey === 'name') {
      return a.displayName.localeCompare(b.displayName);
    }
    const valueOf = (p: RatingPlayer) =>
      sortKey === 'global' ? p.globalRating : p[sortKey as RatingField];
    const diff = valueOf(b) - valueOf(a); // descending
    return diff !== 0 ? diff : a.displayName.localeCompare(b.displayName);
  }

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

  function computeGlobal(p: RatingPlayer): number {
    return Math.round(((p.technique + p.stamina + p.positioning) / 3) * 100) / 100;
  }

  onMount(async () => {
    try {
      players = await api.getRatings();
    } catch (e) {
      showToast('No se pudieron cargar las valoraciones', 'error');
    } finally {
      loading = false;
    }
  });

  async function setRating(userId: number, field: RatingField, value: number) {
    const idx = players.findIndex(p => p.id === userId);
    if (idx === -1) return;

    const prev = players[idx][field];
    // Optimistic update
    players[idx] = { ...players[idx], [field]: value };
    players[idx].globalRating = computeGlobal(players[idx]);
    players = [...players];

    try {
      await api.updateRating(userId, field, value);
    } catch {
      // Revert
      players[idx] = { ...players[idx], [field]: prev };
      players[idx].globalRating = computeGlobal(players[idx]);
      players = [...players];
      showToast('No se pudo actualizar la valoración', 'error');
    }
  }
</script>

<div>
  <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Gestionar Valoraciones de Jugadores</h2>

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

  {#if loading}
    <div class="space-y-3">
      {#each Array(5) as _}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 animate-pulse">
          <div class="flex items-center gap-3 mb-2">
            <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
          </div>
          <div class="space-y-2">
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
            <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
          </div>
        </div>
      {/each}
    </div>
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
  {:else}
    <div class="space-y-2">
      {#each filtered as player (player.id)}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          <!-- Header: avatar + name -->
          <div class="flex items-center gap-3 mb-3">
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-8 h-8 rounded-full object-cover" />
            {:else}
              <div class="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
                <span class="text-sm font-medium text-green-700 dark:text-green-400">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1 truncate">{player.displayName}</span>
          </div>

          <!-- Sub-rating rows -->
          {#each dimensions as { field, label }}
            <div class="flex items-center gap-3 py-1">
              <span class="text-xs text-gray-600 dark:text-gray-400 w-32 flex-shrink-0">{label}</span>
              <div class="flex gap-0.5">
                {#each [1, 2, 3, 4, 5] as star}
                  <button
                    onclick={() => setRating(player.id, field, star)}
                    class="p-0.5 transition-colors"
                    aria-label="{label} nivel {star}"
                  >
                    <svg
                      class="w-5 h-5 {star <= player[field] ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'}"
                      fill={star <= player[field] ? 'currentColor' : 'none'}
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

          <!-- Global row -->
          <div class="flex items-center gap-3 pt-2 mt-2 border-t border-gray-100 dark:border-gray-700">
            <span class="text-xs font-semibold text-gray-700 dark:text-gray-300 w-32 flex-shrink-0">Global</span>
            <div class="relative inline-flex">
              <!-- Empty layer -->
              <div class="flex gap-0.5">
                {#each [1, 2, 3, 4, 5] as _}
                  <svg class="w-5 h-5 text-gray-300 dark:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                  </svg>
                {/each}
              </div>
              <!-- Filled layer, clipped to globalRating / 5 -->
              <div
                class="absolute inset-0 flex gap-0.5 overflow-hidden"
                style="width: {(player.globalRating / 5) * 100}%;"
              >
                {#each [1, 2, 3, 4, 5] as _}
                  <svg class="w-5 h-5 text-amber-400 flex-shrink-0" fill="currentColor" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.562.562 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                  </svg>
                {/each}
              </div>
            </div>
            <span class="text-xs font-medium text-gray-700 dark:text-gray-300 tabular-nums">{player.globalRating.toFixed(2)} / 5</span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
