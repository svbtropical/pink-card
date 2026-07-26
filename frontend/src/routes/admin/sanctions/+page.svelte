<script lang="ts">
  import {
    api,
    type SanctionOverviewRow,
    type SanctionLevel,
    type UserSanctions,
    type SanctionStatus,
  } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let players = $state<SanctionOverviewRow[]>([]);
  let loading = $state(true);
  let search = $state('');

  let selectedPlayer = $state<SanctionOverviewRow | null>(null);
  let userSanctions = $state<(UserSanctions & { status: SanctionStatus }) | null>(null);
  let detailLoading = $state(false);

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

  let filtered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return term ? players.filter(p => p.displayName.toLowerCase().includes(term)) : players;
  });

  let selectedBadge = $derived(selectedPlayer ? statusBadge(selectedPlayer) : { text: '', classes: '' });

  async function loadOverview() {
    try {
      players = await api.getSanctionsOverview();
    } catch {
      showToast('No se pudieron cargar las sanciones', 'error');
    } finally {
      loading = false;
    }
  }

  onMount(loadOverview);

  function formatShortDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function statusBadge(p: SanctionOverviewRow): { text: string; classes: string } {
    if (p.banType === 'permanent') {
      return { text: 'Expulsado', classes: 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400' };
    }
    if (p.banType === 'games') {
      return {
        text: `Baneado: ${p.gamesRemaining} partidos`,
        classes: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400',
      };
    }
    if (p.banType === 'time') {
      return {
        text: `Baneado hasta ${p.bannedUntil ? formatShortDate(p.bannedUntil) : ''}`,
        classes: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400',
      };
    }
    return { text: 'OK', classes: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400' };
  }

  async function selectPlayer(player: SanctionOverviewRow) {
    selectedPlayer = player;
    userSanctions = null;
    detailLoading = true;
    issueLevel = 'small';
    issueReason = '';
    issueExpulsion = false;
    try {
      userSanctions = await api.getUserSanctions(player.id);
    } catch {
      showToast('No se pudo cargar el historial del jugador', 'error');
    } finally {
      detailLoading = false;
    }
  }

  function backToList() {
    selectedPlayer = null;
    userSanctions = null;
  }

  async function refreshAfterAction() {
    await loadOverview();
    if (!selectedPlayer) return;
    const id = selectedPlayer.id;
    try {
      userSanctions = await api.getUserSanctions(id);
    } catch {
      // overview already refreshed; keep previous detail if this fails
    }
    const updated = players.find(p => p.id === id);
    if (updated) selectedPlayer = updated;
  }

  async function submitIssue() {
    if (!selectedPlayer) return;
    if (!issueReason.trim()) {
      showToast('El motivo es obligatorio', 'error');
      return;
    }
    issuing = true;
    try {
      await api.issueSanction(selectedPlayer.id, {
        level: issueLevel,
        reason: issueReason.trim(),
        isExpulsion: issueLevel === 'severe' && issueExpulsion,
      });
      showToast('Sanción emitida', 'success');
      issueReason = '';
      issueExpulsion = false;
      issueLevel = 'small';
      await refreshAfterAction();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo emitir la sanción', 'error');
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
      await refreshAfterAction();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo eliminar la sanción', 'error');
    } finally {
      actionLoading = false;
      deleteTargetId = null;
    }
  }

  async function confirmLiftBan() {
    if (liftTargetId === null) return;
    actionLoading = true;
    try {
      await api.liftBan(liftTargetId);
      showToast('Baneo levantado', 'success');
      await refreshAfterAction();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo levantar el baneo', 'error');
    } finally {
      actionLoading = false;
      liftTargetId = null;
    }
  }

  const banTypeLabels: Record<string, string> = {
    games: 'Por partidos',
    time: 'Por tiempo',
    permanent: 'Permanente (expulsión)',
  };
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    {#if selectedPlayer}
      <!-- Detail view -->
      <button
        type="button"
        onclick={backToList}
        class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4"
      >
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M15 19l-7-7 7-7"/>
        </svg>
        Volver a la lista
      </button>

      <div class="flex items-center gap-3 mb-4">
        {#if selectedPlayer.avatarUrl}
          <img src={selectedPlayer.avatarUrl} alt={selectedPlayer.displayName} class="w-10 h-10 rounded-full object-cover" />
        {:else}
          <div class="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <span class="text-sm font-medium text-gray-600 dark:text-gray-400">{selectedPlayer.displayName.charAt(0).toUpperCase()}</span>
          </div>
        {/if}
        <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100">{selectedPlayer.displayName}</h2>
        <span class="text-xs px-2 py-0.5 rounded-full font-medium {selectedBadge.classes}">{selectedBadge.text}</span>
      </div>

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
    {:else}
      <!-- List view -->
      <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Gestión de Sanciones</h2>

      <div class="mb-4">
        <input
          type="text"
          bind:value={search}
          placeholder="Buscar jugador..."
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-gray-400"
        />
      </div>

      {#if loading}
        <div class="space-y-3">
          {#each Array(5) as _}
            <div class="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 animate-pulse">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
                <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
              </div>
            </div>
          {/each}
        </div>
      {:else if filtered.length === 0}
        <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-8">
          {#if players.length === 0}
            No hay jugadores registrados
          {:else}
            No se encontraron jugadores
          {/if}
        </p>
      {:else}
        <div class="space-y-2">
          {#each filtered as player (player.id)}
            {@const badge = statusBadge(player)}
            <button
              type="button"
              onclick={() => selectPlayer(player)}
              class="w-full text-left p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors flex items-center gap-3"
            >
              {#if player.avatarUrl}
                <img src={player.avatarUrl} alt={player.displayName} class="w-8 h-8 rounded-full object-cover" />
              {:else}
                <div class="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                  <span class="text-sm font-medium text-gray-600 dark:text-gray-400">{player.displayName.charAt(0).toUpperCase()}</span>
                </div>
              {/if}
              <span class="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1 truncate">{player.displayName}</span>
              <span class="text-xs text-gray-500 dark:text-gray-400 tabular-nums flex-shrink-0">{player.activePoints}/3</span>
              <span class="text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 {badge.classes}">{badge.text}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>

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
