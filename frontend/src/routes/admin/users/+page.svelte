<script lang="ts">
  import { api, type ManagedUser } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  let users = $state<ManagedUser[]>([]);
  let loading = $state(true);
  let search = $state('');
  let pendingId = $state<number | null>(null);

  // Redirect non-owners. The real gate is isOwner on the API -- this only
  // keeps the page out of the way of people who cannot use it.
  $effect(() => {
    if (!authStore.loading && !authStore.isOwner) {
      goto('/games');
    }
  });

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    const matched = term
      ? users.filter(u =>
          u.displayName.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
      : users;
    // Admins first, then players; alphabetical within each group.
    const rank = (u: ManagedUser) => (u.role === 'owner' ? 0 : u.role === 'admin' ? 1 : 2);
    return [...matched].sort((a, b) => rank(a) - rank(b) || a.displayName.localeCompare(b.displayName));
  });

  onMount(async () => {
    try {
      users = await api.getManagedUsers();
    } catch {
      showToast('No se pudieron cargar los usuarios', 'error');
    } finally {
      loading = false;
    }
  });

  function replaceRole(userId: number, role: ManagedUser['role']) {
    users = users.map(u => (u.id === userId ? { ...u, role } : u));
  }

  async function promote(user: ManagedUser) {
    pendingId = user.id;
    try {
      await api.promoteUser(user.id);
      replaceRole(user.id, 'admin');
      showToast(`${user.displayName} ya es admin`, 'success');
    } catch {
      showToast('No se pudo dar acceso de admin', 'error');
    } finally {
      pendingId = null;
    }
  }

  async function demote(user: ManagedUser) {
    pendingId = user.id;
    try {
      await api.demoteUser(user.id);
      replaceRole(user.id, 'player');
      showToast(`Se retiró el acceso de admin a ${user.displayName}`, 'success');
    } catch {
      showToast('No se pudo retirar el acceso de admin', 'error');
    } finally {
      pendingId = null;
    }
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

    <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1">Gestionar Administradores</h2>
    <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
      Los admins pueden ver y editar las valoraciones de los jugadores. Dalo solo a quien confíes.
    </p>

    <input
      type="text"
      bind:value={search}
      placeholder="Buscar por nombre o email..."
      class="w-full mb-4 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
    />

    {#if loading}
      <div class="space-y-2">
        {#each Array(5) as _}
          <div class="h-16 bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse"></div>
        {/each}
      </div>
    {:else if filtered.length === 0}
      <p class="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">No hay usuarios que coincidan.</p>
    {:else}
      <ul class="space-y-2">
        {#each filtered as user (user.id)}
          <li class="flex items-center gap-3 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="font-medium text-gray-900 dark:text-gray-100 truncate">{user.displayName}</span>
                {#if user.role === 'owner'}
                  <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Owner</span>
                {:else if user.role === 'admin'}
                  <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">Admin</span>
                {/if}
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
            </div>

            {#if user.role === 'owner'}
              <span class="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">Tú</span>
            {:else if user.role === 'admin'}
              <button
                type="button"
                disabled={pendingId === user.id}
                onclick={() => demote(user)}
                class="flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50 transition-colors"
              >
                Quitar admin
              </button>
            {:else}
              <button
                type="button"
                disabled={pendingId === user.id}
                onclick={() => promote(user)}
                class="flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-700 dark:hover:bg-gray-300 disabled:opacity-50 transition-colors"
              >
                Hacer admin
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
