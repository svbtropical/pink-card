<script lang="ts">
  import { api, type UserSanctions, type SanctionStatus, type SanctionLevel } from '$lib/api/client';
  import { themeStore } from '$lib/stores/theme.svelte';
  import { goto } from '$app/navigation';
  import { showToast } from '$lib/components/Toast.svelte';

  let emailNotifications = $state(false);
  let loading = $state(true);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let saved = $state(false);

  let mySanctions = $state<(UserSanctions & { status: SanctionStatus }) | null>(null);
  let sanctionsLoading = $state(true);
  let sanctionsError = $state<string | null>(null);

  const levelLabels: Record<SanctionLevel, string> = {
    small: 'Leve',
    medium: 'Media',
    severe: 'Grave',
  };

  function formatDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function formatShortDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function statusText(status: SanctionStatus): string {
    if (status.isExpelled) return 'Expulsado';
    if (status.isBanned && status.currentBan) {
      if (status.currentBan.type === 'games') {
        return `Baneado: ${status.gamesRemaining} partidos`;
      }
      if (status.currentBan.type === 'time' && status.currentBan.endAt) {
        return `Baneado hasta ${formatShortDate(status.currentBan.endAt)}`;
      }
    }
    return 'OK';
  }

  $effect(() => {
    api.getNotificationSettings()
      .then((res) => {
        emailNotifications = res.emailNotifications;
      })
      .catch((e) => {
        error = e.message || 'Error al cargar los ajustes';
      })
      .finally(() => {
        loading = false;
      });

    api.getMySanctions()
      .then((res) => {
        mySanctions = res;
      })
      .catch((e) => {
        sanctionsError = e.message || 'Error al cargar las sanciones';
      })
      .finally(() => {
        sanctionsLoading = false;
      });
  });

  async function toggleNotifications() {
    saving = true;
    error = null;
    saved = false;
    try {
      const res = await api.updateNotificationSettings(!emailNotifications);
      emailNotifications = res.emailNotifications;
      saved = true;
      setTimeout(() => { saved = false; }, 2000);
    } catch (e: any) {
      error = e.message || 'Error al guardar';
    } finally {
      saving = false;
    }
  }

  let showDeleteConfirm = $state(false);
  let deletingAccount = $state(false);
  let deleteError = $state<string | null>(null);

  async function handleDeleteAccount() {
    deletingAccount = true;
    deleteError = null;
    try {
      await api.deleteAccount();
      showToast('Cuenta eliminada', 'success');
      goto('/login');
    } catch (e: any) {
      deleteError = e.message || 'Error al eliminar la cuenta';
      deletingAccount = false;
    }
  }
</script>

<div class="max-w-2xl mx-auto p-4">
  <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Ajustes</h1>

  {#if loading}
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6">
      <div class="flex items-center gap-3">
        <div class="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
        <span class="text-gray-500 dark:text-gray-400 text-sm">Cargando ajustes...</span>
      </div>
    </div>
  {:else}
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Notificaciones por email</h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Recibe emails cuando se crea un partido, se alcanza el mínimo de jugadores, o te toca plaza de la lista de espera.
      </p>

      {#if error}
        <div class="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-md text-sm text-red-700 dark:text-red-400">
          {error}
        </div>
      {/if}

      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button
            onclick={toggleNotifications}
            disabled={saving}
            class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 {emailNotifications ? 'bg-[#4f9d78]' : 'bg-gray-300 dark:bg-gray-600'}"
            role="switch"
            aria-checked={emailNotifications}
          >
            <span
              class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform {emailNotifications ? 'translate-x-6' : 'translate-x-1'}"
            ></span>
          </button>
          <span class="text-sm font-medium {emailNotifications ? 'text-gray-600 dark:text-gray-400' : 'text-gray-500 dark:text-gray-400'}">
            {emailNotifications ? 'Activadas' : 'Desactivadas'}
          </span>
        </div>

        {#if saved}
          <span class="text-sm text-green-600 dark:text-green-400 font-medium">Guardado</span>
        {/if}

        {#if saving}
          <div class="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
        {/if}
      </div>
    </div>
  {/if}

    <!-- Dark mode -->
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6 mt-4">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Modo oscuro</h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Cambia la apariencia de la aplicacion.
      </p>

      <div class="flex items-center gap-3">
        <button
          onclick={() => themeStore.toggle()}
          class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 {themeStore.dark ? 'bg-[#4f9d78]' : 'bg-gray-300 dark:bg-gray-600'}"
          role="switch"
          aria-checked={themeStore.dark}
          aria-label="Modo oscuro"
        >
          <span
            class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform {themeStore.dark ? 'translate-x-6' : 'translate-x-1'}"
          ></span>
        </button>
        <span class="text-sm font-medium {themeStore.dark ? 'text-gray-600 dark:text-gray-400' : 'text-gray-500 dark:text-gray-400'}">
          {themeStore.dark ? 'Oscuro' : 'Claro'}
        </span>
      </div>
    </div>

    <!-- Mis sanciones -->
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6 mt-4">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Mis sanciones</h2>

      {#if sanctionsLoading}
        <div class="flex items-center gap-3">
          <div class="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
          <span class="text-gray-500 dark:text-gray-400 text-sm">Cargando sanciones...</span>
        </div>
      {:else if sanctionsError}
        <div class="p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-md text-sm text-red-700 dark:text-red-400">
          {sanctionsError}
        </div>
      {:else if mySanctions}
        <div class="flex items-center justify-between mb-4">
          <span class="text-sm text-gray-600 dark:text-gray-400">Puntos activos: <span class="font-medium text-gray-900 dark:text-gray-100">{mySanctions.activePoints} / 3</span></span>
          <span class="text-xs px-2 py-0.5 rounded-full font-medium {mySanctions.status.isBanned ? 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
            {statusText(mySanctions.status)}
          </span>
        </div>

        {#if mySanctions.sanctions.length === 0}
          <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-4">No tienes sanciones registradas</p>
        {:else}
          <div class="space-y-2">
            {#each [...mySanctions.sanctions].reverse() as s (s.id)}
              <div class="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-100 dark:border-gray-700">
                <div class="flex items-center justify-between gap-2 mb-1">
                  <span class="text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
                    {levelLabels[s.level]} ({s.points} pts)
                  </span>
                  <span class="text-xs text-gray-400 dark:text-gray-500">{formatDate(s.createdAt)}</span>
                </div>
                <p class="text-sm text-gray-700 dark:text-gray-300">{s.reason}</p>
              </div>
            {/each}
          </div>
        {/if}
      {/if}
    </div>

    <!-- Zona de peligro -->
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-red-200 dark:border-red-700 p-6 mt-4">
      <h2 class="text-lg font-semibold text-red-700 dark:text-red-400 mb-1">Eliminar mi cuenta</h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Tu nombre y datos personales se borrarán. El historial de partidos se conserva de forma anónima.
      </p>

      {#if deleteError}
        <div class="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-md text-sm text-red-700 dark:text-red-400">
          {deleteError}
        </div>
      {/if}

      <button
        onclick={() => showDeleteConfirm = true}
        class="px-4 py-2 bg-red-600 dark:bg-red-700 text-white text-sm font-medium rounded-md hover:bg-red-700 dark:hover:bg-red-600 transition-colors"
      >
        Eliminar mi cuenta
      </button>
    </div>
</div>

<!-- Delete account confirmation dialog -->
{#if showDeleteConfirm}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 max-w-sm w-full">
      <h3 class="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">¿Eliminar tu cuenta?</h3>
      <p class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-4">
        Tu nombre y datos personales se borrarán. El historial de partidos se conserva de forma anónima.
        Esta acción no se puede deshacer.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => showDeleteConfirm = false}
          disabled={deletingAccount}
          class="flex-1 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          onclick={handleDeleteAccount}
          disabled={deletingAccount}
          class="flex-1 py-1.5 sm:py-2 bg-red-600 dark:bg-red-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          {deletingAccount ? 'Eliminando...' : 'Sí, eliminar'}
        </button>
      </div>
    </div>
  </div>
{/if}
