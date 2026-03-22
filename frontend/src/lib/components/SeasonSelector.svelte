<script lang="ts">
  import { api, type Season } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';

  let {
    selectedSeason = $bindable<'all' | number>('all'),
    seasons = $bindable<Season[]>([]),
  }: {
    selectedSeason: 'all' | number;
    seasons: Season[];
  } = $props();

  let showNewForm = $state(false);
  let newName = $state('');
  let newStartDate = $state('');
  let creating = $state(false);

  async function handleCreate() {
    if (!newName.trim() || !newStartDate) return;
    creating = true;
    try {
      const isoDate = new Date(newStartDate).toISOString();
      const created = await api.createSeason(newName.trim(), isoDate);
      seasons = [created, ...seasons];
      selectedSeason = created.id;
      showToast('Temporada creada', 'success');
      newName = '';
      newStartDate = '';
      showNewForm = false;
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al crear temporada', 'error');
    } finally {
      creating = false;
    }
  }
</script>

<div class="mb-4">
  <div class="flex flex-wrap items-center gap-2">
    <button
      class="px-3 py-1.5 text-xs font-medium rounded-full transition-colors
        {selectedSeason === 'all'
          ? 'bg-green-600 dark:bg-green-700 text-white'
          : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'}"
      onclick={() => selectedSeason = 'all'}
    >
      Todos los tiempos
    </button>
    {#each seasons as season (season.id)}
      <button
        class="px-3 py-1.5 text-xs font-medium rounded-full transition-colors
          {selectedSeason === season.id
            ? 'bg-green-600 text-white'
            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}"
        onclick={() => selectedSeason = season.id}
      >
        {season.name}
      </button>
    {/each}
    {#if authStore.isAdmin && !showNewForm}
      <button
        class="px-2.5 py-1.5 text-xs font-medium rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500 hover:border-gray-400 dark:hover:border-gray-500 hover:text-gray-500 dark:hover:text-gray-400 transition-colors"
        onclick={() => showNewForm = true}
      >
        + Nueva temporada
      </button>
    {/if}
  </div>

  {#if showNewForm}
    <div class="mt-3 flex items-end gap-2">
      <div class="flex-1">
        <label for="season-name" class="block text-xs text-gray-500 dark:text-gray-400 mb-1">Nombre</label>
        <input
          id="season-name"
          type="text"
          bind:value={newName}
          placeholder="ej. Primavera 2026"
          class="w-full px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
        />
      </div>
      <div>
        <label for="season-start" class="block text-xs text-gray-500 dark:text-gray-400 mb-1">Fecha de inicio</label>
        <input
          id="season-start"
          type="date"
          bind:value={newStartDate}
          class="px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
        />
      </div>
      <button
        onclick={handleCreate}
        disabled={creating || !newName.trim() || !newStartDate}
        class="px-3 py-1.5 text-sm font-medium bg-green-600 dark:bg-green-700 text-white rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
      >
        {creating ? '...' : 'Crear'}
      </button>
      <button
        onclick={() => { showNewForm = false; newName = ''; newStartDate = ''; }}
        class="px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
      >
        Cancelar
      </button>
    </div>
  {/if}
</div>
