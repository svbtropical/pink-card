<script lang="ts">
  import {
    api,
    type SanctionLevel,
    type UserSanctions,
    type SanctionStatus,
  } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let { userId, onchange }: { userId: number; onchange?: () => void } = $props();

  let userSanctions = $state<(UserSanctions & { status: SanctionStatus }) | null>(null);
  let detailLoading = $state(true);

  let issueLevel = $state<SanctionLevel>('small');
  let issueReason = $state('');
  let issueExpulsion = $state(false);
  let issuing = $state(false);

  let deleteTargetId = $state<number | null>(null);
  let liftTargetId = $state<number | null>(null);
  let actionLoading = $state(false);

  const levelLabels: Record<SanctionLevel, string> = {
    small: 'Leve',
    medium: 'Media',
    severe: 'Grave',
  };

  const banTypeLabels: Record<string, string> = {
    games: 'Por partidos',
    time: 'Por tiempo',
    permanent: 'Permanente (expulsión)',
  };

  function formatDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  async function load() {
    detailLoading = true;
    try {
      userSanctions = await api.getUserSanctions(userId);
    } catch {
      showToast('No se pudieron cargar las sanciones', 'error');
    } finally {
      detailLoading = false;
    }
  }

  // Reload whenever the component is pointed at a different player.
  $effect(() => {
    userId;
    issueLevel = 'small';
    issueReason = '';
    issueExpulsion = false;
    issuing = false;
    deleteTargetId = null;
    liftTargetId = null;
    load();
  });

  async function refreshAfterAction() {
    await load();
    onchange?.();
  }

  async function submitIssue() {
    if (!issueReason.trim()) {
      showToast('Escribe un motivo', 'error');
      return;
    }
    issuing = true;
    try {
      await api.issueSanction(userId, {
        level: issueLevel,
        reason: issueReason.trim(),
        isExpulsion: issueLevel === 'severe' ? issueExpulsion : false,
      });
      issueReason = '';
      issueExpulsion = false;
      issueLevel = 'small';
      showToast('Sanción emitida', 'success');
      await refreshAfterAction();
    } catch {
      showToast('No se pudo emitir la sanción', 'error');
    } finally {
      issuing = false;
    }
  }

  async function confirmDeleteSanction() {
    if (deleteTargetId === null) return;
    actionLoading = true;
    try {
      await api.deleteSanction(deleteTargetId);
      showToast('Sanción eliminada', 'success');
      deleteTargetId = null;
      await refreshAfterAction();
    } catch {
      showToast('No se pudo eliminar la sanción', 'error');
    } finally {
      actionLoading = false;
    }
  }

  async function confirmLiftBan() {
    if (liftTargetId === null) return;
    actionLoading = true;
    try {
      await api.liftBan(liftTargetId);
      showToast('Baneo levantado', 'success');
      liftTargetId = null;
      await refreshAfterAction();
    } catch {
      showToast('No se pudo levantar el baneo', 'error');
    } finally {
      actionLoading = false;
    }
  }
</script>

{#if detailLoading}
  <div class="flex justify-center py-12">
    <div class="w-8 h-8 border-4 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
  </div>
{:else if userSanctions}
  <!-- Summary -->
  <div class="mb-4 p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 text-sm space-y-1">
    <div class="flex justify-between">
      <span class="text-gray-600 dark:text-gray-400">Puntos activos</span>
      <span class="font-medium text-gray-900 dark:text-gray-100">{userSanctions.activePoints} / 3</span>
    </div>
    <div class="flex justify-between">
      <span class="text-gray-600 dark:text-gray-400">Puntos histórico</span>
      <span class="font-medium text-gray-900 dark:text-gray-100">{userSanctions.lifetimePoints}</span>
    </div>
    <div class="flex justify-between">
      <span class="text-gray-600 dark:text-gray-400">Veces baneado</span>
      <span class="font-medium text-gray-900 dark:text-gray-100">{userSanctions.timesBanned}</span>
    </div>
  </div>

  <!-- Issue form -->
  <div class="mb-6 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
    <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3">Emitir sanción</h3>

    <div class="mb-3">
      <label for="issue-level" class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Nivel</label>
      <select
        id="issue-level"
        bind:value={issueLevel}
        class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
      >
        <option value="small">Leve</option>
        <option value="medium">Media</option>
        <option value="severe">Grave</option>
      </select>
    </div>

    <div class="mb-3">
      <label for="issue-reason" class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Motivo</label>
      <input
        id="issue-reason"
        type="text"
        bind:value={issueReason}
        required
        placeholder="Motivo de la sanción"
        class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
      />
    </div>

    {#if issueLevel === 'severe'}
      <label class="mb-3 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" bind:checked={issueExpulsion} class="rounded border-gray-300 dark:border-gray-600 focus:ring-gray-400 dark:focus:ring-gray-500" />
        Expulsión
      </label>
    {/if}

    <button
      type="button"
      onclick={submitIssue}
      disabled={issuing}
      class="w-full py-2.5 bg-blush-600 dark:bg-blush-700 text-white text-sm font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {issuing ? 'Emitiendo...' : 'Emitir sanción'}
    </button>
  </div>

  <!-- Sanction history -->
  <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-2">Historial de sanciones</h3>
  {#if userSanctions.sanctions.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-4">No hay sanciones registradas</p>
  {:else}
    <div class="space-y-2 mb-6">
      {#each [...userSanctions.sanctions].reverse() as s (s.id)}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          <div class="flex items-center justify-between gap-2 mb-1">
            <div class="flex items-center gap-2">
              <span class="text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
                {levelLabels[s.level]} ({s.points} pts)
              </span>
              <span class="text-xs px-2 py-0.5 rounded-full font-medium {s.banId ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400' : 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400'}">
                {s.banId ? 'consumida' : 'activa'}
              </span>
            </div>
            <span class="text-xs text-gray-400 dark:text-gray-500">{formatDate(s.createdAt)}</span>
          </div>
          <p class="text-sm text-gray-700 dark:text-gray-300 mb-2">{s.reason}</p>
          {#if !s.banId}
            <button
              type="button"
              onclick={() => deleteTargetId = s.id}
              class="text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
            >
              Eliminar
            </button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  <!-- Ban history -->
  <h3 class="text-sm font-bold text-gray-900 dark:text-gray-100 mb-2">Historial de baneos</h3>
  {#if userSanctions.bans.length === 0}
    <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-4">No hay baneos registrados</p>
  {:else}
    <div class="space-y-2">
      {#each [...userSanctions.bans].reverse() as b (b.id)}
        <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400">
              {banTypeLabels[b.type] ?? b.type}
            </span>
            <span class="text-xs text-gray-400 dark:text-gray-500">{formatDate(b.createdAt)}</span>
          </div>
          <p class="text-sm text-gray-700 dark:text-gray-300 mb-2">{b.reason}</p>
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-2">
            {#if b.liftedAt}
              Levantado el {formatDate(b.liftedAt)}
            {:else if b.type === 'time' && b.endAt}
              Hasta {formatDate(b.endAt)}
            {:else if b.type === 'games'}
              Requiere {b.gamesRequired} partidos desde el {formatDate(b.startAt)}
            {:else}
              Activo
            {/if}
          </p>
          {#if !b.liftedAt}
            <button
              type="button"
              onclick={() => liftTargetId = b.id}
              class="text-xs font-medium text-blush-600 dark:text-blush-400 hover:text-blush-700 dark:hover:text-blush-300"
            >
              Levantar baneo
            </button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
{/if}

<!-- Delete sanction confirmation -->
{#if deleteTargetId !== null}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">¿Eliminar sanción?</h3>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        Esta acción no se puede deshacer.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => deleteTargetId = null}
          class="flex-1 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Mantener
        </button>
        <button
          onclick={confirmDeleteSanction}
          disabled={actionLoading}
          class="flex-1 py-2 bg-red-600 dark:bg-red-700 text-white text-sm font-medium rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          {actionLoading ? 'Eliminando...' : 'Sí, eliminar'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Lift ban confirmation -->
{#if liftTargetId !== null}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">¿Levantar baneo?</h3>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        El jugador podrá volver a inscribirse en los partidos.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => liftTargetId = null}
          class="flex-1 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Cancelar
        </button>
        <button
          onclick={confirmLiftBan}
          disabled={actionLoading}
          class="flex-1 py-2 bg-blush-600 dark:bg-blush-700 text-white text-sm font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50"
        >
          {actionLoading ? 'Levantando...' : 'Sí, levantar'}
        </button>
      </div>
    </div>
  </div>
{/if}
