<script lang="ts">
  import { api, type PlayerGoalEntry, type ConfirmedPlayer } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let { gameId, currentUserId, isAdmin, playerGoals, confirmedPlayers, onGoalsUpdated }: {
    gameId: number;
    currentUserId: number;
    isAdmin: boolean;
    playerGoals: PlayerGoalEntry[];
    confirmedPlayers: ConfirmedPlayer[];
    onGoalsUpdated: () => void;
  } = $props();

  let myGoals = $derived(playerGoals.find(p => p.userId === currentUserId));
  let editingOwn = $state(false);
  let ownGoalInput = $state(0);
  let savingOwn = $state(false);

  let editingPlayerId = $state<number | null>(null);
  let adminGoalInput = $state(0);
  let savingAdmin = $state(false);

  let sortedGoalScorers = $derived(
    [...playerGoals].filter(p => p.goals > 0).sort((a, b) => b.goals - a.goals)
  );

  function startEditOwn() {
    ownGoalInput = myGoals?.goals ?? 0;
    editingOwn = true;
  }

  async function saveOwnGoals() {
    savingOwn = true;
    try {
      await api.submitGoals(gameId, ownGoalInput);
      showToast('Goles guardados', 'success');
      editingOwn = false;
      onGoalsUpdated();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar goles', 'error');
    } finally {
      savingOwn = false;
    }
  }

  function startAdminEdit(userId: number, currentGoals: number) {
    editingPlayerId = userId;
    adminGoalInput = currentGoals;
  }

  async function saveAdminGoals(userId: number) {
    savingAdmin = true;
    try {
      await api.adminEditGoals(gameId, userId, adminGoalInput);
      showToast('Goles actualizados', 'success');
      editingPlayerId = null;
      onGoalsUpdated();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al actualizar goles', 'error');
    } finally {
      savingAdmin = false;
    }
  }
</script>

<div>
  <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Goles</h3>

  <!-- Current user's goals -->
  <div class="mb-4 p-3 bg-green-50 dark:bg-green-900/30 rounded-lg border border-green-100 dark:border-green-700">
    <p class="text-xs text-green-700 dark:text-green-400 font-medium mb-2">Tus goles</p>
    {#if myGoals && !editingOwn}
      <div class="flex items-center justify-between">
        <span class="text-lg font-bold text-gray-900 dark:text-gray-100">{myGoals.goals}</span>
        <button
          onclick={startEditOwn}
          class="text-xs text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 font-medium flex items-center gap-1"
        >
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
          </svg>
          Editar
        </button>
      </div>
    {:else}
      <div class="flex items-center gap-2">
        <input
          type="number"
          min="0"
          max="50"
          bind:value={ownGoalInput}
          class="w-16 text-center text-lg font-bold border border-gray-300 dark:border-gray-600 rounded-lg py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
        />
        <button
          onclick={saveOwnGoals}
          disabled={savingOwn}
          class="px-3 py-1.5 text-sm font-medium text-white bg-green-600 dark:bg-green-700 rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
        >
          {savingOwn ? 'Guardando...' : 'Guardar'}
        </button>
        {#if myGoals}
          <button
            onclick={() => editingOwn = false}
            class="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            Cancelar
          </button>
        {/if}
      </div>
    {/if}
  </div>

  <!-- Goal scorers list -->
  {#if sortedGoalScorers.length > 0}
    <p class="text-xs text-gray-500 dark:text-gray-400 font-medium mb-2">Goleadores</p>
    <div class="space-y-1.5">
      {#each sortedGoalScorers as scorer}
        <div class="flex items-center gap-3 py-2 px-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
          {#if scorer.avatarUrl}
            <img
              src={scorer.avatarUrl}
              alt={scorer.displayName}
              class="w-7 h-7 rounded-full object-cover"
            />
          {:else}
            <div class="w-7 h-7 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
              <span class="text-xs font-medium text-green-700 dark:text-green-400">
                {scorer.displayName.charAt(0).toUpperCase()}
              </span>
            </div>
          {/if}
          <span class="text-sm text-gray-900 dark:text-gray-100 flex-1">{scorer.displayName}</span>

          {#if editingPlayerId === scorer.userId}
            <div class="flex items-center gap-1">
              <input
                type="number"
                min="0"
                max="50"
                bind:value={adminGoalInput}
                class="w-12 text-center text-sm border border-gray-300 dark:border-gray-600 rounded py-1 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400"
              />
              <button
                onclick={() => saveAdminGoals(scorer.userId)}
                disabled={savingAdmin}
                class="text-xs text-green-600 dark:text-green-400 font-medium disabled:opacity-50"
              >
                Guardar
              </button>
              <button
                onclick={() => editingPlayerId = null}
                class="text-xs text-gray-500 dark:text-gray-400"
              >
                Cancelar
              </button>
            </div>
          {:else}
            <span class="text-sm font-semibold text-green-700 dark:text-green-400">{scorer.goals}</span>
            {#if isAdmin}
              <button
                onclick={() => startAdminEdit(scorer.userId, scorer.goals)}
                class="text-gray-400 dark:text-gray-500 hover:text-green-600 dark:hover:text-green-400"
                title="Editar goles"
              >
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
                </svg>
              </button>
            {/if}
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    <p class="text-xs text-gray-400 dark:text-gray-500 italic">Sin goles reportados aún</p>
  {/if}
</div>
