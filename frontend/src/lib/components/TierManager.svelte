<script lang="ts">
  import { api, type TierPlayer } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let players = $state<TierPlayer[]>([]);
  let loading = $state(true);
  let search = $state('');

  let filtered = $derived(
    search.trim()
      ? players.filter(p => p.displayName.toLowerCase().includes(search.toLowerCase()))
      : players
  );

  onMount(async () => {
    try {
      players = await api.getTiers();
    } catch (e) {
      showToast('No se pudieron cargar los niveles', 'error');
    } finally {
      loading = false;
    }
  });

  async function setTier(userId: number, tier: number) {
    const idx = players.findIndex(p => p.id === userId);
    if (idx === -1) return;

    const prev = players[idx].tier;
    // Optimistic update
    players[idx] = { ...players[idx], tier };
    players = [...players];

    try {
      await api.updateTier(userId, tier);
    } catch {
      // Revert
      players[idx] = { ...players[idx], tier: prev };
      players = [...players];
      showToast('No se pudo actualizar el nivel', 'error');
    }
  }
</script>

<div>
  <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Gestionar Niveles de Jugadores</h2>

  <!-- Search -->
  <div class="mb-4">
    <input
      type="text"
      bind:value={search}
      placeholder="Buscar jugador..."
      class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
    />
  </div>

  {#if loading}
    <div class="space-y-3">
      {#each Array(5) as _}
        <div class="flex items-center gap-3 py-2 animate-pulse">
          <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
          <div class="ml-auto flex gap-1">
            <div class="w-6 h-6 bg-gray-200 dark:bg-gray-700 rounded"></div>
            <div class="w-6 h-6 bg-gray-200 dark:bg-gray-700 rounded"></div>
            <div class="w-6 h-6 bg-gray-200 dark:bg-gray-700 rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if filtered.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
      {search.trim() ? 'No se encontraron jugadores' : 'No hay jugadores registrados'}
    </p>
  {:else}
    <div class="space-y-1">
      {#each filtered as player (player.id)}
        <div class="flex items-center gap-3 py-2.5 px-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          {#if player.avatarUrl}
            <img src={player.avatarUrl} alt={player.displayName} class="w-8 h-8 rounded-full object-cover" />
          {:else}
            <div class="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
              <span class="text-sm font-medium text-green-700 dark:text-green-400">{player.displayName.charAt(0).toUpperCase()}</span>
            </div>
          {/if}
          <span class="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1 truncate">{player.displayName}</span>
          <div class="flex gap-0.5">
            {#each [1, 2, 3] as star}
              <button
                onclick={() => setTier(player.id, star)}
                class="p-0.5 transition-colors"
                aria-label="Nivel {star}"
              >
                <svg
                  class="w-6 h-6 {star <= player.tier ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600'}"
                  fill={star <= player.tier ? 'currentColor' : 'none'}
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
    </div>
  {/if}
</div>
