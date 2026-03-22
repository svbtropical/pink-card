<script lang="ts">
  import { api, type Schedule } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  const DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

  let schedule = $state<Schedule | null>(null);
  let loading = $state(true);
  let editing = $state(false);
  let saving = $state(false);

  // Form state
  let formDay = $state(1);
  let formTime = $state('20:00');
  let formLocation = $state('');
  let formFormat = $state<string>('5v5');

  onMount(async () => {
    await loadSchedule();
  });

  async function loadSchedule() {
    loading = true;
    try {
      schedule = await api.getSchedule();
    } catch {
      schedule = null;
    } finally {
      loading = false;
    }
  }

  function openEdit() {
    if (schedule) {
      formDay = schedule.dayOfWeek;
      formTime = schedule.time;
      formLocation = schedule.location;
      formFormat = schedule.format;
    }
    editing = true;
  }

  async function handleToggle() {
    if (!schedule) return;
    const prev = schedule.active;
    schedule = { ...schedule, active: !prev };
    try {
      await api.updateSchedule({
        dayOfWeek: schedule.dayOfWeek,
        time: schedule.time,
        location: schedule.location,
        format: schedule.format,
        active: schedule.active,
      });
    } catch {
      schedule = { ...schedule, active: prev };
      showToast('No se pudo actualizar el estado', 'error');
    }
  }

  async function handleSave() {
    saving = true;
    try {
      schedule = await api.updateSchedule({
        dayOfWeek: formDay,
        time: formTime,
        location: formLocation,
        format: formFormat,
        active: schedule?.active ?? true,
      });
      editing = false;
      showToast('Entrenamiento actualizado', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar', 'error');
    } finally {
      saving = false;
    }
  }
</script>

<div class="mb-4">
  {#if loading}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4 animate-pulse">
      <div class="h-4 bg-gray-200 rounded w-48 mb-2"></div>
      <div class="h-3 bg-gray-200 rounded w-32"></div>
    </div>
  {:else if !schedule && !editing}
    <button
      onclick={openEdit}
      class="w-full bg-white rounded-xl shadow-sm border border-dashed border-green-300 p-4 text-center text-sm font-medium text-green-700 hover:bg-green-50 transition-colors"
    >
      + Configurar Entrenamiento Recurrente
    </button>
  {:else if editing}
    <div class="bg-white rounded-xl shadow-sm border border-green-200 p-4">
      <h3 class="text-sm font-semibold text-gray-900 mb-3">Configurar Entrenamiento</h3>
      <form onsubmit={(e) => { e.preventDefault(); handleSave(); }} class="space-y-3">
        <div>
          <label for="sched-day" class="block text-xs font-medium text-gray-600 mb-1">Dia de la semana</label>
          <select
            id="sched-day"
            bind:value={formDay}
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            {#each DAYS_ES as day, i}
              <option value={i}>{day}</option>
            {/each}
          </select>
        </div>
        <div>
          <label for="sched-time" class="block text-xs font-medium text-gray-600 mb-1">Hora</label>
          <input
            id="sched-time"
            type="time"
            bind:value={formTime}
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>
        <div>
          <label for="sched-loc" class="block text-xs font-medium text-gray-600 mb-1">Ubicacion</label>
          <input
            id="sched-loc"
            type="text"
            bind:value={formLocation}
            placeholder="Ej: Cancha Municipal"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>
        <div>
          <label for="sched-fmt" class="block text-xs font-medium text-gray-600 mb-1">Formato</label>
          <select
            id="sched-fmt"
            bind:value={formFormat}
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500"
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
            class="flex-1 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
          <button
            type="button"
            onclick={() => editing = false}
            class="flex-1 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  {:else if schedule}
    <div class="bg-white rounded-xl shadow-sm border {schedule.active ? 'border-green-200' : 'border-gray-200'} p-4">
      <div class="flex items-center justify-between mb-2">
        <h3 class="text-sm font-semibold text-gray-900">Entrenamiento Recurrente</h3>
        <button
          onclick={handleToggle}
          class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors {schedule.active ? 'bg-green-500' : 'bg-gray-300'}"
          aria-label={schedule.active ? 'Desactivar' : 'Activar'}
        >
          <span class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform {schedule.active ? 'translate-x-6' : 'translate-x-1'}"></span>
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600">
        <span class="font-medium {schedule.active ? 'text-green-700' : 'text-gray-500'}">
          {DAYS_ES[schedule.dayOfWeek]}
        </span>
        <span>{schedule.time}</span>
        <span class="truncate">{schedule.location}</span>
        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
          {schedule.format}
        </span>
      </div>
      <button
        onclick={openEdit}
        class="mt-2 text-xs text-green-600 hover:text-green-700 font-medium"
      >
        Editar
      </button>
    </div>
  {/if}
</div>
