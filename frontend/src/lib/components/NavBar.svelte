<script lang="ts">
  import { authStore } from '$lib/stores/auth.svelte';
  import { api } from '$lib/api/client';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  let mobileMenuOpen = $state(false);
  let inviteModalOpen = $state(false);
  let inviteUrl = $state('');
  let inviteLoading = $state(false);
  let inviteCopied = $state(false);

  function isActive(path: string): boolean {
    return $page.url.pathname.startsWith(path);
  }

  async function handleLogout() {
    await authStore.logout();
    goto('/login');
  }

  async function generateInvite() {
    inviteLoading = true;
    inviteCopied = false;
    try {
      const result = await api.generateInvite();
      inviteUrl = result.inviteUrl;
      inviteModalOpen = true;
    } catch (e) {
      console.error('Failed to generate invite:', e);
    } finally {
      inviteLoading = false;
    }
  }

  async function copyInviteUrl() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      inviteCopied = true;
      setTimeout(() => { inviteCopied = false; }, 2000);
    } catch {
      // Fallback: select text in input
    }
  }

  function closeModal() {
    inviteModalOpen = false;
    inviteUrl = '';
    inviteCopied = false;
  }

  function getInitial(name: string): string {
    return name.charAt(0).toUpperCase();
  }
</script>

<nav class="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-600 sticky top-0 z-50">
  <div class="max-w-6xl mx-auto px-4">
    <div class="flex items-center justify-between h-14">
      <!-- Logo -->
      <a href="/games" class="flex items-center gap-2 text-green-700 dark:text-green-400 font-bold text-lg hover:text-green-800 dark:hover:text-green-300 transition-colors">
        Partio a do Gole
      </a>

      <!-- Desktop nav -->
      <div class="hidden md:flex items-center gap-4">
        <a
          href="/games"
          class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/games') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
        >
          Partidos
        </a>

        {#if authStore.isAdmin}
          <a
            href="/admin/games"
            class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/admin') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Crear partido
          </a>

          <a
            href="/admin/ratings"
            class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/admin/ratings') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Valoraciones
          </a>

          <a
            href="/admin/mock"
            class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors {isActive('/admin/mock') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores de prueba
          </a>

          <button
            onclick={generateInvite}
            disabled={inviteLoading}
            class="px-3 py-1.5 rounded-md text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            {inviteLoading ? 'Generando...' : 'Enlace de invitación'}
          </button>
        {/if}

        <!-- User info -->
        <div class="flex items-center gap-2 ml-2 pl-4 border-l border-gray-200 dark:border-gray-600">
          {#if authStore.user?.avatarUrl}
            <img src={authStore.user.avatarUrl} alt="" class="w-7 h-7 rounded-full" />
          {:else if authStore.user}
            <div class="w-7 h-7 rounded-full bg-green-600 dark:bg-green-700 text-white flex items-center justify-center text-xs font-semibold">
              {getInitial(authStore.user.displayName)}
            </div>
          {/if}

          <span class="text-sm text-gray-700 dark:text-gray-300 font-medium">{authStore.user?.displayName}</span>

          {#if authStore.isAdmin}
            <span class="text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded font-medium">Admin</span>
          {/if}

          <a
            href="/settings"
            class="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
          >
            Ajustes
          </a>

          <button
            onclick={handleLogout}
            class="ml-2 text-sm text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      <!-- Mobile hamburger -->
      <button
        onclick={() => mobileMenuOpen = !mobileMenuOpen}
        class="md:hidden p-2 rounded-md text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
        aria-label="Toggle menu"
      >
        {#if mobileMenuOpen}
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        {:else}
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        {/if}
      </button>
    </div>

    <!-- Mobile menu -->
    {#if mobileMenuOpen}
      <div class="md:hidden border-t border-gray-100 dark:border-gray-700 py-2">
        <!-- User info -->
        <div class="flex items-center gap-2 px-3 py-2 mb-1">
          {#if authStore.user?.avatarUrl}
            <img src={authStore.user.avatarUrl} alt="" class="w-7 h-7 rounded-full" />
          {:else if authStore.user}
            <div class="w-7 h-7 rounded-full bg-green-600 dark:bg-green-700 text-white flex items-center justify-center text-xs font-semibold">
              {getInitial(authStore.user.displayName)}
            </div>
          {/if}
          <span class="text-sm text-gray-700 dark:text-gray-300 font-medium">{authStore.user?.displayName}</span>
          {#if authStore.isAdmin}
            <span class="text-xs bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded font-medium">Admin</span>
          {/if}
        </div>

        <a
          href="/games"
          onclick={() => mobileMenuOpen = false}
          class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/games') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
        >
          Partidos
        </a>

        {#if authStore.isAdmin}
          <a
            href="/admin/games"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/admin') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Crear partido
          </a>

          <a
            href="/admin/ratings"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/admin/ratings') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Valoraciones
          </a>

          <a
            href="/admin/mock"
            onclick={() => mobileMenuOpen = false}
            class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/admin/mock') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
          >
            Jugadores de prueba
          </a>

          <button
            onclick={() => { mobileMenuOpen = false; generateInvite(); }}
            disabled={inviteLoading}
            class="w-full text-left px-3 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-md disabled:opacity-50"
          >
            {inviteLoading ? 'Generando...' : 'Generar enlace de invitación'}
          </button>
        {/if}

        <a
          href="/settings"
          onclick={() => mobileMenuOpen = false}
          class="block px-3 py-2 text-sm font-medium rounded-md {isActive('/settings') ? 'bg-green-50 dark:bg-green-900 text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
        >
          Ajustes
        </a>

        <button
          onclick={() => { mobileMenuOpen = false; handleLogout(); }}
          class="w-full text-left px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md"
        >
          Cerrar sesión
        </button>
      </div>
    {/if}
  </div>
</nav>

<!-- Invite URL Modal -->
{#if inviteModalOpen}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onclick={closeModal} onkeydown={(e) => e.key === 'Escape' && closeModal()}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl dark:shadow-gray-900/20 max-w-md w-full p-6" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Enlace de invitación generado</h3>
      <p class="text-sm text-gray-600 dark:text-gray-400 mb-4">Comparte este enlace para invitar jugadores. Caduca en 7 días.</p>

      <div class="flex gap-2">
        <input
          type="text"
          readonly
          value={inviteUrl}
          class="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 truncate"
        />
        <button
          onclick={copyInviteUrl}
          class="px-4 py-2 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-md hover:bg-green-700 dark:hover:bg-green-600 transition-colors whitespace-nowrap"
        >
          {inviteCopied ? '¡Copiado!' : 'Copiar'}
        </button>
      </div>

      <button
        onclick={closeModal}
        class="mt-4 w-full px-4 py-2 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
      >
        Cerrar
      </button>
    </div>
  </div>
{/if}
