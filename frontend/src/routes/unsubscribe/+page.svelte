<script lang="ts">
  import { api } from '$lib/api/client';
  import { page } from '$app/stores';

  let loading = $state(true);
  let success = $state(false);
  let error = $state<string | null>(null);

  $effect(() => {
    const token = $page.url.searchParams.get('token');

    if (!token) {
      error = 'Enlace invalido';
      loading = false;
      return;
    }

    api.unsubscribe(token)
      .then(() => {
        success = true;
      })
      .catch(() => {
        error = 'El enlace no es valido o ha expirado';
      })
      .finally(() => {
        loading = false;
      });
  });
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 p-4">
  <div class="max-w-md w-full bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
    {#if loading}
      <div class="flex flex-col items-center gap-3">
        <div class="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin"></div>
        <p class="text-gray-500 text-sm">Procesando...</p>
      </div>
    {:else if success}
      <div class="flex flex-col items-center gap-4">
        <div class="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
          <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h1 class="text-xl font-semibold text-gray-900 mb-2">Baja confirmada</h1>
          <p class="text-sm text-gray-600">
            Te has dado de baja correctamente. Ya no recibiras emails de Partio a do Gole.
          </p>
        </div>
        <a
          href="/games"
          class="mt-2 inline-block px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 transition-colors"
        >
          Volver a la app
        </a>
      </div>
    {:else if error}
      <div class="flex flex-col items-center gap-4">
        <div class="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
          <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <div>
          <h1 class="text-xl font-semibold text-gray-900 mb-2">Error</h1>
          <p class="text-sm text-gray-600">{error}</p>
        </div>
        <a
          href="/games"
          class="mt-2 inline-block px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 transition-colors"
        >
          Volver a la app
        </a>
      </div>
    {/if}
  </div>
</div>
