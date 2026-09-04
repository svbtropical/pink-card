<script lang="ts">
  import { api, type RosterPlayer, type ManagedUser, type SanctionOverviewRow } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { onMount } from 'svelte';

  let players = $state<RosterPlayer[]>([]);
  let roles = $state<Map<number, ManagedUser['role']>>(new Map());
  let banned = $state<Set<number>>(new Set());
  let loading = $state(true);
  let search = $state('');

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return term
      ? players.filter(p => p.displayName.toLowerCase().includes(term))
      : players;
  });

  onMount(async () => {
    try {
      players = await api.getRoster();
    } catch {
      showToast('No se pudieron cargar los jugadores', 'error');
      loading = false;
      return;
    }

    // Ban state is admin-only information; never request it as a plain player.
    if (authStore.isAdmin) {
      try {
        const overview: SanctionOverviewRow[] = await api.getSanctionsOverview();
        banned = new Set(overview.filter(r => r.isBanned || r.isExpelled).map(r => r.id));
      } catch {
        // Non-fatal: the list still works without ban badges.
      }
    }

    // Roles are owner-only information.
    if (authStore.isOwner) {
      try {
        const managed = await api.getManagedUsers();
        roles = new Map(managed.map(u => [u.id, u.role]));
      } catch {
        // Non-fatal: the list still works without role badges.
      }
    }

    loading = false;
  });
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Jugadores</h2>

    <input
      type="text"
      bind:value={search}
      placeholder="Buscar jugador..."
      class="w-full mb-4 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
    />

    {#if loading}
      <div class="space-y-2">
        {#each Array(6) as _}
          <div class="h-16 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse"></div>
        {/each}
      </div>
    {:else if filtered.length === 0}
      <p class="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
        No hay jugadores que coincidan.
      </p>
    {:else}
      <ul class="space-y-2">
        {#each filtered as player (player.id)}
          <li>
            <a
              href="/players/{player.id}"
              class="flex items-center gap-3 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <Avatar
                src={player.avatarUrl}
                name={player.displayName}
                class="w-10 h-10 rounded-full flex-shrink-0 object-cover"
                fallbackClass="w-10 h-10 rounded-full flex-shrink-0 bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-200 flex items-center justify-center text-sm font-medium"
              />

              <span class="min-w-0 flex-1 font-medium text-gray-900 dark:text-gray-100 truncate">
                {player.displayName}
              </span>

              {#if roles.get(player.id) === 'owner'}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Owner</span>
              {:else if roles.get(player.id) === 'admin'}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">Admin</span>
              {/if}

              {#if banned.has(player.id)}
                <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">Baneado</span>
              {/if}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
