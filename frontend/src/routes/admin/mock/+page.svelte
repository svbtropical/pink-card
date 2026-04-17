<script lang="ts">
  import { api } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let name = $state('');
  let creating = $state(false);
  let wiping = $state(false);

  let canCreate = $derived(name.trim().length > 0 && !creating);

  async function create() {
    if (!canCreate) return;
    const trimmed = name.trim();
    creating = true;
    try {
      await api.createMockPlayer(trimmed);
      showToast(`Jugador creado: ${trimmed}`, 'success');
      name = '';
    } catch {
      showToast('No se pudo crear el jugador', 'error');
    } finally {
      creating = false;
    }
  }

  async function wipe() {
    if (!confirm('Esta acción no se puede deshacer. ¿Continuar?')) return;
    wiping = true;
    try {
      const r = await api.wipeMockData();
      showToast(
        `Borrado: ${r.usersDeleted} usuarios, ${r.gamesDeleted} partidos, ${r.gamePlayersDeleted} asignaciones`,
        'success'
      );
    } catch {
      showToast('No se pudo limpiar', 'error');
    } finally {
      wiping = false;
    }
  }
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    <h1 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Jugadores de prueba</h1>

    <!-- Create player -->
    <div class="mb-4 p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      <h2 class="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Crear jugador de prueba</h2>
      <form
        onsubmit={(e) => { e.preventDefault(); create(); }}
        class="flex gap-2"
      >
        <input
          type="text"
          bind:value={name}
          placeholder="Nombre del jugador"
          maxlength="100"
          class="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
        />
        <button
          type="submit"
          disabled={!canCreate}
          class="px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-shrink-0 bg-green-600 dark:bg-green-700 text-white hover:bg-green-700 dark:hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {creating ? 'Creando...' : 'Crear jugador'}
        </button>
      </form>
    </div>

    <!-- Wipe data -->
    <div class="p-4 bg-white dark:bg-gray-800 rounded-lg border border-red-200 dark:border-red-900">
      <h2 class="text-sm font-semibold text-red-700 dark:text-red-400 mb-2">⚠ Limpiar datos de prueba</h2>
      <p class="text-xs text-gray-600 dark:text-gray-400 mb-3">
        Elimina todos los usuarios (excepto tu cuenta), partidos, goles, votos, temporadas, horarios y tokens. Tu cuenta admin permanece.
      </p>
      <div class="flex justify-end">
        <button
          type="button"
          onclick={wipe}
          disabled={wiping}
          class="px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-red-600 dark:bg-red-700 text-white hover:bg-red-700 dark:hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {wiping ? 'Limpiando...' : 'Limpiar todo'}
        </button>
      </div>
    </div>
  </div>
</div>
