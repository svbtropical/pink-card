<script lang="ts">
  import { authStore } from '$lib/stores/auth.svelte';
  import { api, type Game } from '$lib/api/client';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let editId = $derived($page.url.searchParams.get('edit'));
  let isEdit = $derived(!!editId);

  let date = $state('');
  let time = $state('');
  let location = $state('');
  let format = $state<'5v5' | '7v7' | '11v11'>('5v5');
  let category = $state<'training' | 'match'>('training');
  let maxPlayers = $state(12);
  let submitting = $state(false);
  let formError = $state<string | null>(null);
  let loadingEdit = $state(false);
  let showCancelDialog = $state(false);

  // Redirect non-admins
  $effect(() => {
    if (!authStore.loading && !authStore.isAdmin) {
      goto('/games');
    }
  });

  // Load game data in edit mode
  onMount(async () => {
    if (editId) {
      loadingEdit = true;
      try {
        const game = await api.getGame(parseInt(editId, 10));
        const gameDate = new Date(game.date);
        date = gameDate.toISOString().split('T')[0];
        time = gameDate.toTimeString().slice(0, 5);
        location = game.location;
        format = game.format;
        category = game.category;
        maxPlayers = game.maxPlayers;
      } catch (e) {
        formError = 'No se pudieron cargar los datos del partido';
      } finally {
        loadingEdit = false;
      }
    }
  });

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!date || !time || !location) {
      formError = 'Por favor completa todos los campos obligatorios';
      return;
    }

    submitting = true;
    formError = null;

    try {
      const dateTime = new Date(`${date}T${time}:00`).toISOString();

      if (isEdit && editId) {
        await api.updateGame(parseInt(editId, 10), {
          date: dateTime,
          location,
          format,
          category,
          maxPlayers,
        });
        showToast('Partido actualizado', 'success');
        goto(`/games/${editId}`);
      } else {
        const newGame = await api.createGame({
          date: dateTime,
          location,
          format,
          category,
          maxPlayers,
        });
        showToast('Partido creado', 'success');
        goto(`/games/${newGame.id}`);
      }
    } catch (e) {
      formError = e instanceof Error ? e.message : 'No se pudo guardar el partido';
    } finally {
      submitting = false;
    }
  }

  async function handleCancel() {
    if (!editId) return;
    submitting = true;
    try {
      await api.cancelGame(parseInt(editId, 10));
      showToast('Partido cancelado', 'info');
      goto('/games');
    } catch (e) {
      formError = e instanceof Error ? e.message : 'No se pudo cancelar el partido';
    } finally {
      submitting = false;
      showCancelDialog = false;
    }
  }
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <!-- Header -->
    <div class="flex items-center gap-3 mb-6">
      <a href="/games" class="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400" aria-label="Volver a partidos">
        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M15 19l-7-7 7-7"/>
        </svg>
      </a>
      <h1 class="text-xl font-bold text-gray-900 dark:text-gray-100">
        {isEdit ? 'Editar partido' : 'Crear partido'}
      </h1>
    </div>

    {#if loadingEdit}
      <div class="flex justify-center py-12">
        <div class="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    {:else}
      <form onsubmit={handleSubmit} class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
        {#if formError}
          <div class="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-400 text-sm rounded-lg">
            {formError}
          </div>
        {/if}

        <!-- Date -->
        <div class="mb-4">
          <label for="date" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Fecha</label>
          <input
            id="date"
            type="date"
            bind:value={date}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
          />
        </div>

        <!-- Time -->
        <div class="mb-4">
          <label for="time" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Hora</label>
          <input
            id="time"
            type="time"
            bind:value={time}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
          />
        </div>

        <!-- Location -->
        <div class="mb-4">
          <label for="location" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Lugar</label>
          <input
            id="location"
            type="text"
            bind:value={location}
            required
            placeholder="ej. Cancha del parque 3"
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
          />
        </div>

        <!-- Format -->
        <div class="mb-4">
          <label for="format" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Formato</label>
          <select
            id="format"
            bind:value={format}
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
          >
            <option value="5v5">5v5</option>
            <option value="7v7">7v7</option>
            <option value="11v11">11v11</option>
          </select>
        </div>

        <!-- Category -->
        <div class="mb-4">
          <label for="category" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Categoría</label>
          <select
            id="category"
            bind:value={category}
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
          >
            <option value="training">Entrenamiento</option>
            <option value="match">Partido</option>
          </select>
        </div>

        <!-- Max Players -->
        <div class="mb-6">
          <label for="maxPlayers" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Máx. jugadores</label>
          <input
            id="maxPlayers"
            type="number"
            bind:value={maxPlayers}
            min="2"
            max="30"
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
          />
        </div>

        <!-- Submit -->
        <button
          type="submit"
          disabled={submitting}
          class="w-full py-2.5 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {#if submitting}
            Guardando...
          {:else}
            {isEdit ? 'Actualizar partido' : 'Crear partido'}
          {/if}
        </button>

        <!-- Cancel Game (edit mode only) -->
        {#if isEdit}
          <button
            type="button"
            onclick={() => showCancelDialog = true}
            disabled={submitting}
            class="w-full mt-3 py-2.5 border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 text-sm font-medium rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50"
          >
            Cancelar partido
          </button>
        {/if}
      </form>
    {/if}
  </div>
</div>

<!-- Cancel confirmation dialog -->
{#if showCancelDialog}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">¿Cancelar partido?</h3>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Se cancelará el partido y se notificará a todos los jugadores. Esta acción no se puede deshacer.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => showCancelDialog = false}
          class="flex-1 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Mantener partido
        </button>
        <button
          onclick={handleCancel}
          disabled={submitting}
          class="flex-1 py-2 bg-red-600 dark:bg-red-700 text-white text-sm font-medium rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          {submitting ? 'Cancelando...' : 'Sí, cancelar'}
        </button>
      </div>
    </div>
  </div>
{/if}
