<script lang="ts">
  import type { GameDetail, GameStats } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import ScoreEntry from '$lib/components/ScoreEntry.svelte';
  import GoalEntry from '$lib/components/GoalEntry.svelte';
  import MvpVoting from '$lib/components/MvpVoting.svelte';
  import { formatShortDate, formatFormat, formatCategory } from '$lib/utils/format';

  let { game, stats, loading, onRefresh }: {
    game: GameDetail;
    stats: GameStats | null;
    loading: boolean;
    onRefresh: () => void;
  } = $props();

  let currentUserId = $derived(authStore.user?.id ?? 0);
  let isAdmin = $derived(authStore.isAdmin);
</script>

<div>
  <!-- Game info header -->
  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-4">
    <div class="flex items-start justify-between mb-3">
      <div>
        <h2 class="text-lg font-semibold text-gray-900">{formatShortDate(game.date)}</h2>
        <p class="text-sm text-gray-500">{game.location}</p>
      </div>
      <div class="flex gap-1.5 flex-shrink-0">
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
          {formatFormat(game.format)}
        </span>
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium
          {game.category === 'match' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-600'}">
          {formatCategory(game.category)}
        </span>
      </div>
    </div>

    {#if game.status === 'cancelled'}
      <div class="px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
        <p class="text-sm font-medium text-red-700">Este partido ha sido cancelado</p>
      </div>
    {/if}
  </div>

  {#if loading}
    <!-- Loading skeleton -->
    <div class="animate-pulse space-y-4">
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div class="h-4 bg-gray-200 rounded w-20 mb-3"></div>
        <div class="h-12 bg-gray-200 rounded w-40 mx-auto"></div>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div class="h-4 bg-gray-200 rounded w-16 mb-3"></div>
        <div class="h-8 bg-gray-200 rounded w-32"></div>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div class="h-4 bg-gray-200 rounded w-12 mb-3"></div>
        {#each Array(3) as _}
          <div class="h-10 bg-gray-200 rounded mb-2"></div>
        {/each}
      </div>
    </div>
  {:else}
    <!-- Score section -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-4">
      <ScoreEntry {game} onScoreUpdated={onRefresh} />
    </div>

    <!-- Goals section -->
    {#if stats && currentUserId}
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-4">
        <GoalEntry
          gameId={game.id}
          {currentUserId}
          {isAdmin}
          playerGoals={stats.playerGoals}
          confirmedPlayers={game.confirmedPlayers}
          onGoalsUpdated={onRefresh}
        />
      </div>

      <!-- MVP section -->
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-4">
        <MvpVoting
          gameId={game.id}
          {currentUserId}
          confirmedPlayers={game.confirmedPlayers}
          mvpVotes={stats.mvpVotes}
          mvpWinners={stats.mvpWinners}
          onVoteCast={onRefresh}
        />
      </div>
    {/if}

    <!-- Attendance list -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <h3 class="text-sm font-semibold text-gray-700 mb-3">
        Asistencia ({game.confirmedPlayers.length})
      </h3>
      <div class="space-y-1.5">
        {#each game.confirmedPlayers as player}
          <div class="flex items-center gap-3 py-1.5 px-3">
            {#if player.avatarUrl}
              <img
                src={player.avatarUrl}
                alt={player.displayName}
                class="w-6 h-6 rounded-full object-cover"
              />
            {:else}
              <div class="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                <span class="text-xs font-medium text-green-700">
                  {player.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <span class="text-sm text-gray-700">{player.displayName}</span>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>
