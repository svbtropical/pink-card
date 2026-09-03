<script lang="ts">
  import {
    api,
    type SanctionOverviewRow,
  } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import SanctionManager from '$lib/components/SanctionManager.svelte';

  let players = $state<SanctionOverviewRow[]>([]);
  let loading = $state(true);
  let search = $state('');

  let selectedPlayer = $state<SanctionOverviewRow | null>(null);

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return term ? players.filter(p => p.displayName.toLowerCase().includes(term)) : players;
  });

  let selectedBadge = $derived(selectedPlayer ? statusBadge(selectedPlayer) : { text: '', classes: '' });

  async function loadOverview() {
    try {
      players = await api.getSanctionsOverview();
    } catch {
      showToast('No se pudieron cargar las sanciones', 'error');
    } finally {
      loading = false;
    }
  }

  onMount(loadOverview);

  function formatShortDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function statusBadge(p: SanctionOverviewRow): { text: string; classes: string } {
    if (p.banType === 'permanent') {
      return { text: 'Expulsado', classes: 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400' };
    }
    if (p.banType === 'games') {
      return {
        text: `Baneado: ${p.gamesRemaining} partidos`,
        classes: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400',
      };
    }
    if (p.banType === 'time') {
      return {
        text: `Baneado hasta ${p.bannedUntil ? formatShortDate(p.bannedUntil) : ''}`,
        classes: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400',
      };
    }
    return { text: 'OK', classes: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400' };
  }

  function selectPlayer(player: SanctionOverviewRow) {
    selectedPlayer = player;
  }

  function backToList() {
    selectedPlayer = null;
  }
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    {#if selectedPlayer}
      <!-- Detail view -->
      <button
        type="button"
        onclick={backToList}
        class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4"
      >
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M15 19l-7-7 7-7"/>
        </svg>
        Volver a la lista
      </button>

      <div class="flex items-center gap-3 mb-4">
        <Avatar src={selectedPlayer.avatarUrl} name={selectedPlayer.displayName}
          class="w-10 h-10 rounded-full object-cover"
          fallbackClass="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-700 text-sm font-medium text-gray-600 dark:text-gray-400" />
        <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100">{selectedPlayer.displayName}</h2>
        <span class="text-xs px-2 py-0.5 rounded-full font-medium {selectedBadge.classes}">{selectedBadge.text}</span>
      </div>

      <SanctionManager userId={selectedPlayer.id} onchange={loadOverview} />
    {:else}
      <!-- List view -->
      <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Gestión de Sanciones</h2>

      <div class="mb-4">
        <input
          type="text"
          bind:value={search}
          placeholder="Buscar jugador..."
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
        />
      </div>

      {#if loading}
        <div class="space-y-3">
          {#each Array(5) as _}
            <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 animate-pulse">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
                <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
              </div>
            </div>
          {/each}
        </div>
      {:else if filtered.length === 0}
        <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
          {#if players.length === 0}
            No hay jugadores registrados
          {:else}
            No se encontraron jugadores
          {/if}
        </p>
      {:else}
        <div class="space-y-2">
          {#each filtered as player (player.id)}
            {@const badge = statusBadge(player)}
            <button
              type="button"
              onclick={() => selectPlayer(player)}
              class="w-full text-left p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors flex items-center gap-3"
            >
              <Avatar src={player.avatarUrl} name={player.displayName}
                class="w-8 h-8 rounded-full object-cover flex-shrink-0"
                fallbackClass="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 text-sm font-medium text-gray-600 dark:text-gray-400 flex-shrink-0" />
              <span class="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1 truncate">{player.displayName}</span>
              <span class="text-xs text-gray-500 dark:text-gray-400 tabular-nums flex-shrink-0">{player.activePoints}/3</span>
              <span class="text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 {badge.classes}">{badge.text}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>
