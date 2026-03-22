<script lang="ts">
  import { api } from '$lib/api/client';
  import { themeStore } from '$lib/stores/theme.svelte';

  let emailNotifications = $state(false);
  let loading = $state(true);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let saved = $state(false);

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
</script>

<div class="max-w-2xl mx-auto p-4">
  <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Ajustes</h1>

  {#if loading}
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6">
      <div class="flex items-center gap-3">
        <div class="w-5 h-5 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
        <span class="text-gray-500 dark:text-gray-400 text-sm">Cargando ajustes...</span>
      </div>
    </div>
  {:else}
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-6">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">Notificaciones por email</h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Recibe emails cuando se crea un partido, se alcanza el minimo de jugadores, o te toca plaza de la lista de espera.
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
            class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-50 {emailNotifications ? 'bg-green-600' : 'bg-gray-300 dark:bg-gray-600'}"
            role="switch"
            aria-checked={emailNotifications}
          >
            <span
              class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform {emailNotifications ? 'translate-x-6' : 'translate-x-1'}"
            ></span>
          </button>
          <span class="text-sm font-medium {emailNotifications ? 'text-green-700 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'}">
            {emailNotifications ? 'Activadas' : 'Desactivadas'}
          </span>
        </div>

        {#if saved}
          <span class="text-sm text-green-600 dark:text-green-400 font-medium">Guardado</span>
        {/if}

        {#if saving}
          <div class="w-4 h-4 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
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
          class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 {themeStore.dark ? 'bg-green-600' : 'bg-gray-300 dark:bg-gray-600'}"
          role="switch"
          aria-checked={themeStore.dark}
          aria-label="Modo oscuro"
        >
          <span
            class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform {themeStore.dark ? 'translate-x-6' : 'translate-x-1'}"
          ></span>
        </button>
        <span class="text-sm font-medium {themeStore.dark ? 'text-green-700 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'}">
          {themeStore.dark ? 'Oscuro' : 'Claro'}
        </span>
      </div>
    </div>
</div>
