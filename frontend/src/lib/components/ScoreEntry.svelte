<script lang="ts">
  import { api, type GameDetail } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let { game, onScoreUpdated }: {
    game: GameDetail;
    onScoreUpdated: () => void;
  } = $props();

  let editing = $state(false);
  let scoreHome = $state(0);
  let scoreAway = $state(0);
  let saving = $state(false);

  // Sync input values when game prop changes (e.g., after refresh)
  $effect(() => {
    if (!editing) {
      scoreHome = game.scoreHome ?? 0;
      scoreAway = game.scoreAway ?? 0;
    }
  });

  let hasScore = $derived(game.scoreHome !== null && game.scoreAway !== null);

  let resultBadge = $derived(() => {
    if (!game.result) return null;
    switch (game.result) {
      case 'W': return { text: 'Victoria', color: 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400' };
      case 'D': return { text: 'Empate', color: 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300' };
      case 'L': return { text: 'Derrota', color: 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400' };
      default: return null;
    }
  });

  function startEdit() {
    scoreHome = game.scoreHome ?? 0;
    scoreAway = game.scoreAway ?? 0;
    editing = true;
  }

  async function handleSave() {
    saving = true;
    try {
      await api.submitScore(game.id, scoreHome, scoreAway);
      showToast('Resultado guardado', 'success');
      editing = false;
      onScoreUpdated();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar resultado', 'error');
    } finally {
      saving = false;
    }
  }
</script>

<div>
  <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Resultado</h3>

  {#if hasScore && !editing}
    {#if game.category === 'training' && game.captainHomeName}
      <div class="flex items-center justify-center gap-3 py-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
        <div class="text-center">
          <span class="block text-xs font-medium text-green-700 dark:text-green-400 mb-1">Equipo {game.captainHomeName}</span>
          <span class="text-3xl font-bold text-gray-900 dark:text-gray-100">{game.scoreHome}</span>
        </div>
        <span class="text-lg text-gray-400 dark:text-gray-500">-</span>
        <div class="text-center">
          <span class="block text-xs font-medium text-red-600 dark:text-red-400 mb-1">Equipo {game.captainAwayName}</span>
          <span class="text-3xl font-bold text-gray-900 dark:text-gray-100">{game.scoreAway}</span>
        </div>
      </div>
    {:else}
      <div class="flex items-center justify-center gap-4 py-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
        <span class="text-3xl font-bold text-gray-900 dark:text-gray-100">{game.scoreHome}</span>
        <span class="text-lg text-gray-400 dark:text-gray-500">-</span>
        <span class="text-3xl font-bold text-gray-900 dark:text-gray-100">{game.scoreAway}</span>
        {#if resultBadge()}
          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium {resultBadge()!.color}">
            {resultBadge()!.text}
          </span>
        {/if}
      </div>
    {/if}
    <button
      onclick={startEdit}
      class="mt-2 text-xs text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 font-medium"
    >
      Editar resultado
    </button>
  {:else}
    <div class="flex items-center justify-center gap-3">
      <div class="text-center">
        <label for="score-home" class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{game.category === 'training' ? (game.captainHomeName ? `Equipo ${game.captainHomeName}` : 'Equipo A') : 'Local'}</label>
        <input
          id="score-home"
          type="number"
          min="0"
          max="99"
          bind:value={scoreHome}
          class="w-16 text-center text-xl font-bold border border-gray-300 dark:border-gray-600 rounded-lg py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
        />
      </div>
      <span class="text-lg text-gray-400 dark:text-gray-500 mt-5">-</span>
      <div class="text-center">
        <label for="score-away" class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{game.category === 'training' ? (game.captainAwayName ? `Equipo ${game.captainAwayName}` : 'Equipo B') : 'Visitante'}</label>
        <input
          id="score-away"
          type="number"
          min="0"
          max="99"
          bind:value={scoreAway}
          class="w-16 text-center text-xl font-bold border border-gray-300 dark:border-gray-600 rounded-lg py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-green-500"
        />
      </div>
    </div>
    <div class="flex justify-center gap-2 mt-3">
      {#if hasScore}
        <button
          onclick={() => editing = false}
          class="px-4 py-1.5 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Cancelar
        </button>
      {/if}
      <button
        onclick={handleSave}
        disabled={saving}
        class="px-4 py-1.5 text-sm font-medium text-white bg-green-600 dark:bg-green-700 rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Guardar resultado'}
      </button>
    </div>
  {/if}
</div>
