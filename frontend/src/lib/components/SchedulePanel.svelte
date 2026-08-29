<script lang="ts">
  import { api, type Schedule } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { previewsStore } from '$lib/stores/previews.svelte';
  import { onMount } from 'svelte';

  const DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

  let schedules = $state<Schedule[]>([]);
  let loading = $state(true);
  let editingId = $state<number | 'new' | null>(null);
  let saving = $state(false);
  let deletingId = $state<number | null>(null);

  // Form state
  let formDay = $state(1);
  let formTime = $state('20:00');
  let formLocation = $state('');
  let formFormat = $state<string>('5v5');

  onMount(async () => {
    await loadSchedules();
  });

  async function loadSchedules() {
    loading = true;
    try {
      schedules = await api.getSchedules();
    } catch {
      schedules = [];
    } finally {
      loading = false;
    }
  }

  function openNew() {
    formDay = 1;
    formTime = '20:00';
    formLocation = '';
    formFormat = '5v5';
    editingId = 'new';
  }

  function openEdit(s: Schedule) {
    formDay = s.dayOfWeek;
    formTime = s.time;
    formLocation = s.location;
    formFormat = s.format;
    editingId = s.id;
  }

  function cancelEdit() {
    editingId = null;
  }

  async function handleToggle(s: Schedule) {
    const prev = s.active;
    const idx = schedules.findIndex(x => x.id === s.id);
    if (idx === -1) return;
    schedules[idx] = { ...s, active: !prev };
    try {
      await api.updateSchedule(s.id, {
        dayOfWeek: s.dayOfWeek,
        time: s.time,
        location: s.location,
        format: s.format,
        active: !prev,
      });
      await previewsStore.load();
    } catch {
      schedules[idx] = { ...s, active: prev };
      showToast('No se pudo actualizar el estado', 'error');
    }
  }

  async function handleSave() {
    saving = true;
    try {
      const data = {
        dayOfWeek: formDay,
        time: formTime,
        location: formLocation,
        format: formFormat,
        active: true,
      };

      if (editingId === 'new') {
        const created = await api.createSchedule(data);
        schedules = [...schedules, created];
        showToast('Entrenamiento creado', 'success');
      } else if (typeof editingId === 'number') {
        const existing = schedules.find(s => s.id === editingId);
        const updated = await api.updateSchedule(editingId, {
          ...data,
          active: existing?.active ?? true,
        });
        schedules = schedules.map(s => s.id === editingId ? updated : s);
        showToast('Entrenamiento actualizado', 'success');
      }
      editingId = null;
      await previewsStore.load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar', 'error');
    } finally {
      saving = false;
    }
  }

  async function handleDelete(id: number) {
    deletingId = id;
    try {
      await api.deleteSchedule(id);
      schedules = schedules.filter(s => s.id !== id);
      showToast('Entrenamiento eliminado', 'success');
      await previewsStore.load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al eliminar', 'error');
    } finally {
      deletingId = null;
    }
  }
</script>

<div class="mb-4 space-y-2">
  {#if loading}
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4 animate-pulse">
      <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-48 mb-2"></div>
      <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
    </div>
  {:else}
    <!-- Existing schedules -->
    {#each schedules as s (s.id)}
      {#if editingId === s.id}
        <!-- Editing this schedule -->
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-4">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Editar Entrenamiento</h3>
          <form onsubmit={(e) => { e.preventDefault(); handleSave(); }} class="space-y-3">
            <div>
              <label for="sched-day-{s.id}" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Dia de la semana</label>
              <select
                id="sched-day-{s.id}"
                bind:value={formDay}
                class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
              >
                {#each DAYS_ES as day, i}
                  <option value={i}>{day}</option>
                {/each}
              </select>
            </div>
            <div>
              <label for="sched-time-{s.id}" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Hora</label>
              <input
                id="sched-time-{s.id}"
                type="time"
                bind:value={formTime}
                class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
              />
            </div>
            <div>
              <label for="sched-loc-{s.id}" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Ubicacion</label>
              <input
                id="sched-loc-{s.id}"
                type="text"
                bind:value={formLocation}
                placeholder="Ej: Cancha Municipal"
                class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
              />
            </div>
            <div>
              <label for="sched-fmt-{s.id}" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Formato</label>
              <select
                id="sched-fmt-{s.id}"
                bind:value={formFormat}
                class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
              >
                <option value="5v5">5v5</option>
                <option value="7v7">7v7</option>
                <option value="11v11">11v11</option>
              </select>
            </div>
            <div class="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={saving || !formLocation.trim()}
                class="flex-1 py-1.5 sm:py-2 bg-blush-600 dark:bg-blush-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
              <button
                type="button"
                onclick={cancelEdit}
                class="flex-1 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      {:else}
        <!-- Display schedule card -->
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border {s.active ? 'border-gray-300 dark:border-gray-500' : 'border-gray-200 dark:border-gray-600'} p-3 sm:p-4">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-xs sm:text-sm font-semibold {s.active ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}">
              {DAYS_ES[s.dayOfWeek]}
            </span>
            <button
              onclick={() => handleToggle(s)}
              class="relative inline-flex h-5 sm:h-6 w-9 sm:w-11 items-center rounded-full transition-colors {s.active ? 'bg-[#4f9d78]' : 'bg-gray-300 dark:bg-gray-600'}"
              aria-label={s.active ? 'Desactivar' : 'Activar'}
            >
              <span class="inline-block h-3.5 sm:h-4 w-3.5 sm:w-4 transform rounded-full bg-white transition-transform {s.active ? 'translate-x-[18px] sm:translate-x-6' : 'translate-x-1'}"></span>
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
            <span>{s.time}</span>
            <span class="truncate">{s.location}</span>
            <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-medium bg-info-100 dark:bg-info-900 text-info-700 dark:text-info-300 border border-info-200 dark:border-info-800">
              {s.format}
            </span>
          </div>
          <div class="flex gap-3 mt-1.5">
            <button
              onclick={() => openEdit(s)}
              class="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"
            >
              Editar
            </button>
            <button
              onclick={() => handleDelete(s.id)}
              disabled={deletingId === s.id}
              class="text-[10px] sm:text-xs text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 font-medium disabled:opacity-50"
            >
              {deletingId === s.id ? 'Eliminando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      {/if}
    {/each}

    <!-- New schedule form -->
    {#if editingId === 'new'}
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 p-4">
        <h3 class="text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Nuevo Entrenamiento</h3>
        <form onsubmit={(e) => { e.preventDefault(); handleSave(); }} class="space-y-3">
          <div>
            <label for="sched-day-new" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Dia de la semana</label>
            <select
              id="sched-day-new"
              bind:value={formDay}
              class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
            >
              {#each DAYS_ES as day, i}
                <option value={i}>{day}</option>
              {/each}
            </select>
          </div>
          <div>
            <label for="sched-time-new" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Hora</label>
            <input
              id="sched-time-new"
              type="time"
              bind:value={formTime}
              class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
            />
          </div>
          <div>
            <label for="sched-loc-new" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Ubicacion</label>
            <input
              id="sched-loc-new"
              type="text"
              bind:value={formLocation}
              placeholder="Ej: Cancha Municipal"
              class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
            />
          </div>
          <div>
            <label for="sched-fmt-new" class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Formato</label>
            <select
              id="sched-fmt-new"
              bind:value={formFormat}
              class="w-full px-3 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
            >
              <option value="5v5">5v5</option>
              <option value="7v7">7v7</option>
              <option value="11v11">11v11</option>
            </select>
          </div>
          <div class="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving || !formLocation.trim()}
              class="flex-1 py-1.5 sm:py-2 bg-blush-600 dark:bg-blush-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Crear'}
            </button>
            <button
              type="button"
              onclick={cancelEdit}
              class="flex-1 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    {:else}
      <!-- Add new button -->
      <button
        onclick={openNew}
        class="w-full bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-dashed border-gray-300 dark:border-gray-600 p-3 sm:p-4 text-center text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
      >
        + Agregar Entrenamiento Recurrente
      </button>
    {/if}
  {/if}
</div>
