<script lang="ts">
  import { api, type Rankings, type Season } from '$lib/api/client';
  import SeasonSelector from './SeasonSelector.svelte';
  import { onMount } from 'svelte';

  let selectedSeason = $state<'all' | number>('all');
  let seasons = $state<Season[]>([]);
  let rankings = $state<Rankings | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);

  async function fetchRankings(season: 'all' | number) {
    loading = true;
    error = null;
    try {
      rankings = await api.getRankings(season);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Error al cargar clasificación';
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    try {
      const [seasonsData] = await Promise.all([
        api.getSeasons(),
        fetchRankings('all'),
      ]);
      seasons = seasonsData;
    } catch {
      // Rankings fetch already handles its own errors
    }
  });

  // Refetch when season changes
  $effect(() => {
    fetchRankings(selectedSeason);
  });

  let isEmpty = $derived(
    rankings &&
    rankings.gamesPlayed.length === 0 &&
    rankings.topScorers.length === 0 &&
    rankings.mostMvps.length === 0
  );
</script>

<div>
  <SeasonSelector bind:selectedSeason bind:seasons />

  {#if loading}
    <!-- Skeleton placeholders -->
    <div class="space-y-4">
      {#each Array(3) as _}
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4 animate-pulse">
          <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded w-40 mb-3"></div>
          {#each Array(3) as __}
            <div class="flex items-center gap-3 py-2">
              <div class="w-6 h-4 bg-gray-200 dark:bg-gray-700 rounded"></div>
              <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
              <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-28 flex-1"></div>
              <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded-full w-8"></div>
            </div>
          {/each}
        </div>
      {/each}
    </div>
  {:else if error}
    <div class="text-center py-12">
      <p class="text-red-500 dark:text-red-400 text-sm mb-3">{error}</p>
      <button
        class="text-sm text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 font-medium"
        onclick={() => fetchRankings(selectedSeason)}
      >
        Reintentar
      </button>
    </div>
  {:else if isEmpty}
    <div class="text-center py-12">
      <p class="text-gray-400 dark:text-gray-500 text-sm">Sin estadísticas aún</p>
    </div>
  {:else if rankings}
    <div class="space-y-4">
      <!-- Most Games Played -->
      {#if rankings.gamesPlayed.length > 0}
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
            <svg class="w-4 h-4 text-amber-500" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/>
            </svg>
            Más partidos jugados
          </h3>
          <div class="divide-y divide-gray-50 dark:divide-gray-700">
            {#each rankings.gamesPlayed as entry, i}
              <div class="flex items-center gap-3 py-2">
                <span class="w-6 text-right text-xs font-bold {i === 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}">#{i + 1}</span>
                <div class="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                  {#if entry.avatarUrl}
                    <img src={entry.avatarUrl} alt="" class="w-8 h-8 rounded-full object-cover" />
                  {:else}
                    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{entry.displayName.charAt(0).toUpperCase()}</span>
                  {/if}
                </div>
                <span class="text-sm text-gray-900 dark:text-gray-100 flex-1 truncate">{entry.displayName}</span>
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium {i === 0 ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
                  {entry.count}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Top Scorer -->
      {#if rankings.topScorers.length > 0}
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
            <svg class="w-4 h-4 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 2 C12 2, 7 7, 7 12 C7 17, 12 22, 12 22"/>
              <path d="M12 2 C12 2, 17 7, 17 12 C17 17, 12 22, 12 22"/>
              <line x1="2" y1="12" x2="22" y2="12"/>
            </svg>
            Máximo goleador
          </h3>
          <div class="divide-y divide-gray-50 dark:divide-gray-700">
            {#each rankings.topScorers as entry, i}
              <div class="flex items-center gap-3 py-2">
                <span class="w-6 text-right text-xs font-bold {i === 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}">#{i + 1}</span>
                <div class="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                  {#if entry.avatarUrl}
                    <img src={entry.avatarUrl} alt="" class="w-8 h-8 rounded-full object-cover" />
                  {:else}
                    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{entry.displayName.charAt(0).toUpperCase()}</span>
                  {/if}
                </div>
                <span class="text-sm text-gray-900 dark:text-gray-100 flex-1 truncate">{entry.displayName}</span>
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium {i === 0 ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
                  {entry.totalGoals}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Most MVPs -->
      {#if rankings.mostMvps.length > 0}
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
            <svg class="w-4 h-4 text-purple-500" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
            </svg>
            Más MVPs
          </h3>
          <div class="divide-y divide-gray-50 dark:divide-gray-700">
            {#each rankings.mostMvps as entry, i}
              <div class="flex items-center gap-3 py-2">
                <span class="w-6 text-right text-xs font-bold {i === 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}">#{i + 1}</span>
                <div class="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                  {#if entry.avatarUrl}
                    <img src={entry.avatarUrl} alt="" class="w-8 h-8 rounded-full object-cover" />
                  {:else}
                    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{entry.displayName.charAt(0).toUpperCase()}</span>
                  {/if}
                </div>
                <span class="text-sm text-gray-900 dark:text-gray-100 flex-1 truncate">{entry.displayName}</span>
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium {i === 0 ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
                  {entry.mvpCount}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
