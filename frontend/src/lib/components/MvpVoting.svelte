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
      showToast('MVP vote cast!', 'success');
      confirmTarget = null;
      onVoteCast();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to cast vote', 'error');
    } finally {
      voting = false;
    }
  }
</script>

<div>
  <h3 class="text-sm font-semibold text-gray-700 mb-3">MVP</h3>

  {#if hasVoted || mvpWinners.length > 0}
    <!-- Winners display -->
    {#if mvpWinners.length > 0}
      <div class="mb-4">
        {#each mvpWinners as winner}
          <div class="flex items-center gap-3 py-3 px-4 bg-amber-50 rounded-lg border border-amber-200 mb-2">
            <span class="text-xl" role="img" aria-label="Trophy">&#127942;</span>
            {#if winner.avatarUrl}
              <img
                src={winner.avatarUrl}
                alt={winner.displayName}
                class="w-8 h-8 rounded-full object-cover"
              />
            {:else}
              <div class="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
                <span class="text-sm font-medium text-amber-700">
                  {winner.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <div class="flex-1">
              <p class="text-sm font-semibold text-gray-900">{winner.displayName}</p>
              <p class="text-xs text-amber-600">{winner.voteCount} {winner.voteCount === 1 ? 'vote' : 'votes'}</p>
            </div>
          </div>
        {/each}
        {#if mvpWinners.length > 1}
          <p class="text-xs text-amber-600 font-medium text-center">Tied for MVP!</p>
        {/if}
      </div>
    {/if}

    <!-- Vote breakdown -->
    {#if mvpVotes.length > 0}
      <p class="text-xs text-gray-500 font-medium mb-2">Vote Breakdown</p>
      <div class="space-y-1">
        {#each mvpVotes as vote}
          <div class="flex items-center gap-2 py-1.5 px-3 bg-gray-50 rounded text-xs text-gray-600">
            <span class="font-medium text-gray-700">{vote.voterName}</span>
            <span class="text-gray-400">voted for</span>
            <span class="font-medium text-green-700">{vote.voteeName}</span>
          </div>
        {/each}
      </div>
    {:else if hasVoted}
      <p class="text-xs text-gray-400 italic">Your vote has been recorded. Waiting for more votes.</p>
    {/if}
  {:else}
    <!-- Voting interface -->
    <p class="text-xs text-gray-500 mb-3">Vote for the best player (your vote is final)</p>

    {#if candidates.length === 0}
      <p class="text-xs text-gray-400 italic">No other attendees to vote for</p>
    {:else}
      <div class="space-y-1.5">
        {#each candidates as player}
          <button
            onclick={() => confirmTarget = player}
            disabled={voting}
            class="w-full flex items-center gap-3 py-2.5 px-3 bg-white rounded-lg border border-gray-200 hover:border-green-300 hover:bg-green-50 transition-colors text-left disabled:opacity-50"
          >
            {#if player.avatarUrl}
              <img
                src={player.avatarUrl}
                alt={player.displayName}
                class="w-7 h-7 rounded-full object-cover"
              />
            {:else}
              <div class="w-7 h-7 rounded-full bg-green-100 flex items-center justify-center">
                <span class="text-xs font-medium text-green-700">
                  {player.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <span class="text-sm text-gray-900">{player.displayName}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<!-- Vote confirmation dialog -->
{#if confirmTarget}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white rounded-xl shadow-xl p-6 mx-4 max-w-sm w-full">
      <h3 class="text-lg font-semibold text-gray-900 mb-2">Vote for MVP</h3>
      <p class="text-sm text-gray-500 mb-4">
        Vote for <span class="font-medium text-gray-700">{confirmTarget.displayName}</span> as MVP? This cannot be changed.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => confirmTarget = null}
          class="flex-1 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          onclick={() => castVote(confirmTarget!.id)}
          disabled={voting}
          class="flex-1 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
        >
          {voting ? 'Voting...' : 'Confirm Vote'}
        </button>
      </div>
    </div>
  </div>
{/if}
