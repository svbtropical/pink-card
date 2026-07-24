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
  <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
    <div class="flex items-start justify-between mb-3">
      <div>
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{formatShortDate(game.date)}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">{game.location}</p>
      </div>
      <div class="flex gap-1.5 flex-shrink-0">
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-info-100 dark:bg-info-900 text-info-700 dark:text-info-300 border border-info-200 dark:border-info-800">
          {formatFormat(game.format)}
        </span>
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium
          {game.category === 'match' ? 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
          {formatCategory(game.category)}
        </span>
      </div>
    </div>

    {#if game.status === 'cancelled'}
      <div class="px-3 py-2 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-lg">
        <p class="text-sm font-medium text-red-700 dark:text-red-400">Este partido ha sido cancelado</p>
      </div>
    {/if}
  </div>

  {#if loading && game.status !== 'cancelled'}
    <!-- Loading skeleton -->
    <div class="animate-pulse space-y-4">
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-20 mb-3"></div>
        <div class="h-12 bg-gray-200 dark:bg-gray-700 rounded w-40 mx-auto"></div>
      </div>
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-16 mb-3"></div>
        <div class="h-8 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
      </div>
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-12 mb-3"></div>
        {#each Array(3) as _}
          <div class="h-10 bg-gray-200 dark:bg-gray-700 rounded mb-2"></div>
        {/each}
      </div>
    </div>
  {:else}
    {#if game.status !== 'cancelled'}
    <!-- Score section -->
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
      <ScoreEntry {game} onScoreUpdated={onRefresh} />
    </div>

    <!-- Goals section -->
    {#if stats && currentUserId}
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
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
      <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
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
    {/if}

    <!-- Attendance list -->
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
      <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
        Jugadores ({game.confirmedPlayers.length})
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
              <div class="w-6 h-6 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                <span class="text-xs font-medium text-gray-600 dark:text-gray-400">
                  {player.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            {/if}
            <span class="text-sm text-gray-700 dark:text-gray-300">{player.displayName}</span>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>
