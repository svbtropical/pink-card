<script lang="ts">
  import { api, type ConfirmedPlayer, type MvpVoteEntry, type MvpWinner } from '$lib/api/client';
  import { showToast } from '$lib/components/Toast.svelte';

  let { gameId, currentUserId, confirmedPlayers, mvpVotes, mvpWinners, onVoteCast }: {
    gameId: number;
    currentUserId: number;
    confirmedPlayers: ConfirmedPlayer[];
    mvpVotes: MvpVoteEntry[];
    mvpWinners: MvpWinner[];
    onVoteCast: () => void;
  } = $props();

  let voting = $state(false);
  let confirmTarget = $state<ConfirmedPlayer | null>(null);

  let hasVoted = $derived(mvpVotes.some(v => v.voterId === currentUserId));

  // Eligible candidates: confirmed players excluding self
  let candidates = $derived(
    confirmedPlayers.filter(p => p.id !== currentUserId)
  );

  async function castVote(voteeId: number) {
    voting = true;
    try {
      await api.castMvpVote(gameId, voteeId);
      showToast('¡Voto de MVP registrado!', 'success');
      confirmTarget = null;
      onVoteCast();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al votar', 'error');
    } finally {
      voting = false;
    }
  }
</script>

<div>
  <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">MVP</h3>

  {#if hasVoted}
    <!-- Winners display -->
    {#if mvpWinners.length > 0}
      <div class="mb-4">
        {#each mvpWinners as winner}
          <div class="flex items-center gap-3 py-3 px-4 bg-amber-50 dark:bg-amber-900/30 rounded-lg border border-amber-200 dark:border-amber-700 mb-2">
            <span class="text-xl" role="img" aria-label="Trophy">&#127942;</span>
            {#if winner.avatarUrl}
              <img
                src={winner.avatarUrl}
                alt={winner.displayName}
                class="w-8 h-8 rounded-full object-cover"
              />
            {:else}
              <div class="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
                <span class="text-sm font-medium text-amber-700 dark:text-amber-400">
                  {winner.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <div class="flex-1">
              <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">{winner.displayName}</p>
              <p class="text-xs text-amber-600 dark:text-amber-400">{winner.voteCount} {winner.voteCount === 1 ? 'voto' : 'votos'}</p>
            </div>
          </div>
        {/each}
        {#if mvpWinners.length > 1}
          <p class="text-xs text-amber-600 dark:text-amber-400 font-medium text-center">¡Empate en MVP!</p>
        {/if}
      </div>
    {/if}

    <!-- Vote breakdown -->
    {#if mvpVotes.length > 0}
      <p class="text-xs text-gray-500 dark:text-gray-400 font-medium mb-2">Desglose de votos</p>
      <div class="space-y-1">
        {#each mvpVotes as vote}
          <div class="flex items-center gap-2 py-1.5 px-3 bg-gray-50 dark:bg-gray-900 rounded text-xs text-gray-600 dark:text-gray-400">
            <span class="font-medium text-gray-700 dark:text-gray-300">{vote.voterName}</span>
            <span class="text-gray-400 dark:text-gray-500">votó por</span>
            <span class="font-medium text-green-700 dark:text-green-400">{vote.voteeName}</span>
          </div>
        {/each}
      </div>
    {:else if hasVoted}
      <p class="text-xs text-gray-400 dark:text-gray-500 italic">Tu voto ha sido registrado. Esperando más votos.</p>
    {/if}
  {:else}
    <!-- Voting interface -->
    <p class="text-xs text-gray-500 dark:text-gray-400 mb-3">Vota por el mejor jugador (tu voto es definitivo)</p>

    {#if candidates.length === 0}
      <p class="text-xs text-gray-400 dark:text-gray-500 italic">No hay otros asistentes para votar</p>
    {:else}
      <div class="space-y-1.5">
        {#each candidates as player}
          <button
            onclick={() => confirmTarget = player}
            disabled={voting}
            class="w-full flex items-center gap-3 py-2.5 px-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-600 hover:border-green-300 dark:hover:border-green-700 hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors text-left disabled:opacity-50"
          >
            {#if player.avatarUrl}
              <img
                src={player.avatarUrl}
                alt={player.displayName}
                class="w-7 h-7 rounded-full object-cover"
              />
            {:else}
              <div class="w-7 h-7 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
                <span class="text-xs font-medium text-green-700 dark:text-green-400">
                  {player.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <span class="text-sm text-gray-900 dark:text-gray-100">{player.displayName}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<!-- Vote confirmation dialog -->
{#if confirmTarget}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Votar MVP</h3>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
        ¿Votar por <span class="font-medium text-gray-700 dark:text-gray-300">{confirmTarget.displayName}</span> como MVP? No se puede cambiar.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => confirmTarget = null}
          class="flex-1 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Cancelar
        </button>
        <button
          onclick={() => castVote(confirmTarget!.id)}
          disabled={voting}
          class="flex-1 py-2 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
        >
          {voting ? 'Votando...' : 'Confirmar voto'}
        </button>
      </div>
    </div>
  </div>
{/if}
