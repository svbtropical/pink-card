<script lang="ts">
  import { api, type RosterPlayer, type PlayerStats, type ManagedUser } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import SanctionManager from '$lib/components/SanctionManager.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  const userId = $derived(parseInt($page.params.id ?? '', 10));

  let player = $state<RosterPlayer | null>(null);
  let stats = $state<PlayerStats | null>(null);
  let seasons = $state<{ id: number; name: string }[]>([]);
  let season = $state('all');
  let role = $state<ManagedUser['role'] | null>(null);
  let loading = $state(true);
  let statsLoading = $state(true);
  let promoting = $state(false);
  // Whether this player has EVER played, independent of the currently
  // selected season. Drives the season selector's visibility so picking a
  // season the player sat out doesn't make the selector unmount itself.
  let hasEverPlayed = $state(false);

  let hasPlayed = $derived(stats !== null && stats.gamesPlayed > 0);

  // Loads the player's identity and (for owners) their role. Takes the id as
  // a parameter and only assigns to state -- it must never synchronously read
  // userId/season itself, or the $effect below could retrigger on its own writes.
  async function loadIdentity(id: number) {
    loading = true;
    player = null;
    role = null;
    try {
      const roster = await api.getRoster();
      player = roster.find(p => p.id === id) ?? null;
    } catch {
      showToast('No se pudo cargar el jugador', 'error');
    }

    if (authStore.isOwner) {
      try {
        const managed = await api.getManagedUsers();
        role = managed.find(u => u.id === id)?.role ?? null;
      } catch {
        // Non-fatal: promote controls stay hidden.
      }
    }

    try {
      const allTimeStats = await api.getPlayerStats(id, 'all');
      hasEverPlayed = allTimeStats.gamesPlayed > 0;
    } catch {
      hasEverPlayed = false;
    }

    loading = false;
  }

  // Loads stats for a given player + season. Same rule: parameters only, no
  // synchronous reads of the outer userId/season inside the effect body.
  async function loadStats(id: number, s: string) {
    statsLoading = true;
    stats = null;
    try {
      stats = await api.getPlayerStats(id, s);
    } catch {
      showToast('No se pudieron cargar las estadísticas', 'error');
    } finally {
      statsLoading = false;
    }
  }

  // One-time load: the season list doesn't depend on which player is shown.
  onMount(async () => {
    try {
      seasons = await api.getSeasons();
    } catch {
      // Non-fatal: the selector simply will not render.
    }
  });

  // Re-run whenever the route param changes -- SvelteKit reuses this
  // component instance across /players/1 -> /players/2, so onMount alone
  // would leave the identity stuck on the previous player.
  $effect(() => {
    const id = userId;
    loadIdentity(id);
  });

  // Re-run on player OR season change. Because this effect owns the reload,
  // the season <select> below just assigns `season = value` -- no separate
  // reload call is needed or wanted.
  $effect(() => {
    const id = userId;
    const s = season;
    loadStats(id, s);
  });

  async function promote() {
    promoting = true;
    try {
      await api.promoteUser(userId);
      role = 'admin';
      showToast(`${player?.displayName} ya es admin`, 'success');
    } catch {
      showToast('No se pudo dar acceso de admin', 'error');
    } finally {
      promoting = false;
    }
  }

  let deleteReason = $state('');
  let confirmingDelete = $state(false);
  let deleting = $state(false);

  async function confirmDelete() {
    if (!deleteReason.trim()) {
      showToast('Escribe un motivo', 'error');
      return;
    }
    deleting = true;
    try {
      const result = await api.deleteUser(userId, deleteReason.trim());
      showToast(result.message, 'success');
      goto('/players');
    } catch {
      showToast('No se pudo eliminar la cuenta', 'error');
      deleting = false;
      confirmingDelete = false;
    }
  }

  async function demote() {
    promoting = true;
    try {
      await api.demoteUser(userId);
      role = 'player';
      showToast(`Se retiró el acceso de admin a ${player?.displayName}`, 'success');
    } catch {
      showToast('No se pudo retirar el acceso de admin', 'error');
    } finally {
      promoting = false;
    }
  }
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/players" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    {#if loading}
      <div class="h-20 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse mb-4"></div>
    {:else if !player}
      <p class="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">Jugador no encontrado.</p>
    {:else}
      <div class="flex items-center gap-3 mb-6">
        <Avatar
          src={player.avatarUrl}
          name={player.displayName}
          class="w-14 h-14 rounded-full flex-shrink-0 object-cover"
          fallbackClass="w-14 h-14 rounded-full flex-shrink-0 bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-200 flex items-center justify-center text-lg font-medium"
        />
        <div class="min-w-0">
          <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 truncate">{player.displayName}</h2>
          {#if role === 'owner'}
            <span class="text-xs text-amber-700 dark:text-amber-400">Owner</span>
          {:else if role === 'admin'}
            <span class="text-xs text-gray-500 dark:text-gray-400">Admin</span>
          {/if}
        </div>
      </div>

      <!-- Tier 1: public stats -->
      <section class="mb-6">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100">Estadísticas</h3>
          {#if hasEverPlayed && seasons.length > 0}
            <select
              value={season}
              onchange={(e) => (season = (e.currentTarget as HTMLSelectElement).value)}
              class="px-2 py-1 rounded-lg text-xs border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="all">Histórico</option>
              {#each seasons as s (s.id)}
                <option value={String(s.id)}>{s.name}</option>
              {/each}
            </select>
          {/if}
        </div>

        {#if statsLoading}
          <div class="h-16 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse"></div>
        {:else if !hasPlayed}
          <p class="text-sm text-gray-500 dark:text-gray-400 py-6 text-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
            Aún no hay partidos jugados.
          </p>
        {:else if stats}
          <div class="grid grid-cols-3 gap-2">
            {#each [
              { label: 'Partidos', value: stats.gamesPlayed },
              { label: 'Goles', value: stats.goals },
              { label: 'MVPs', value: stats.mvps },
            ] as stat}
              <div class="p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-center">
                <p class="text-xl font-bold text-gray-900 dark:text-gray-100">{stat.value}</p>
                <p class="text-xs text-gray-500 dark:text-gray-400">{stat.label}</p>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <!-- Tier 2: admins only -->
      {#if authStore.isAdmin}
        <section class="mb-6 pt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3">Sanciones</h3>
          <SanctionManager {userId} />
        </section>
      {/if}

      <!-- Tier 3: the owner only -->
      {#if authStore.isOwner && role !== 'owner'}
        <section class="pt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-1">Permisos</h3>
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-3">
            Los admins pueden ver y editar las valoraciones de los jugadores.
          </p>
          {#if role === 'admin'}
            <button
              type="button"
              disabled={promoting}
              onclick={demote}
              class="px-3 py-1.5 rounded-lg text-sm font-medium border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50 transition-colors"
            >
              Quitar admin
            </button>
          {:else}
            <button
              type="button"
              disabled={promoting}
              onclick={promote}
              class="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-700 dark:hover:bg-gray-300 disabled:opacity-50 transition-colors"
            >
              Hacer admin
            </button>
          {/if}
        </section>

        <section class="pt-6 mt-6 border-t border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-bold text-red-700 dark:text-red-400 mb-1">Eliminar cuenta</h3>
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-3">
            Si el jugador ya ha jugado partidos, su cuenta se anonimiza para conservar
            el historial. Si no, se borra por completo. En ambos casos desaparece de la lista.
          </p>
          <textarea
            bind:value={deleteReason}
            rows="2"
            placeholder="Motivo (obligatorio)..."
            class="w-full mb-3 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-red-400 focus:border-red-400"
          ></textarea>
          <button
            type="button"
            disabled={deleting || !deleteReason.trim()}
            onclick={() => confirmingDelete = true}
            class="px-3 py-1.5 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            Eliminar cuenta
          </button>
        </section>
      {/if}
    {/if}
  </div>
</div>

{#if confirmingDelete && player}
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
    <div class="bg-white dark:bg-gray-800 rounded-lg p-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
        ¿Eliminar a {player.displayName}?
      </h3>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Esta acción no se puede deshacer.
      </p>
      <div class="flex gap-2 justify-end">
        <button
          type="button"
          disabled={deleting}
          onclick={() => confirmingDelete = false}
          class="px-3 py-1.5 rounded-lg text-sm text-gray-600 dark:text-gray-300 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={deleting}
          onclick={confirmDelete}
          class="px-3 py-1.5 rounded-lg text-sm bg-red-600 text-white disabled:opacity-50"
        >
          Eliminar
        </button>
      </div>
    </div>
  </div>
{/if}
