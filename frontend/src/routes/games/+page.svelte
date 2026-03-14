<script lang="ts">
  import { gamesStore } from '$lib/stores/games.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import { formatShortDate, formatFormat } from '$lib/utils/format';

  // Fetch games when tab changes
  $effect(() => {
    const status = gamesStore.activeTab === 'upcoming' ? 'upcoming' : 'past';
    gamesStore.fetchGames(status);
  });
</script>

<div class="min-h-screen bg-gray-50">
  <div class="max-w-lg mx-auto px-4 py-6">
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-xl font-bold text-gray-900">Games</h1>
      {#if authStore.isAdmin}
        <a
          href="/admin/games"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Create Game
        </a>
      {/if}
    </div>

    <!-- Tabs -->
    <div class="flex bg-gray-100 rounded-lg p-1 mb-6">
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'upcoming'
            ? 'bg-white text-gray-900 shadow-sm'
            : 'text-gray-500 hover:text-gray-700'}"
        onclick={() => gamesStore.setActiveTab('upcoming')}
      >
        Upcoming
      </button>
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'history'
            ? 'bg-white text-gray-900 shadow-sm'
            : 'text-gray-500 hover:text-gray-700'}"
        onclick={() => gamesStore.setActiveTab('history')}
      >
        History
      </button>
    </div>

    <!-- Content -->
    {#if gamesStore.loading}
      <!-- Loading skeletons -->
      <div class="flex flex-col gap-3">
        <GameCard skeleton={true} />
        <GameCard skeleton={true} />
        <GameCard skeleton={true} />
      </div>
    {:else if gamesStore.error}
      <div class="text-center py-12">
        <p class="text-red-500 text-sm mb-3">{gamesStore.error}</p>
        <button
          class="text-sm text-green-600 hover:text-green-700 font-medium"
          onclick={() => gamesStore.refresh()}
        >
          Try again
        </button>
      </div>
    {:else if gamesStore.games.length === 0}
      <div class="text-center py-12">
        <p class="text-gray-400 text-sm">
          {gamesStore.activeTab === 'upcoming'
            ? 'No upcoming games'
            : 'No past games'}
        </p>
      </div>
    {:else if gamesStore.activeTab === 'upcoming'}
      <!-- Upcoming: Full game cards -->
      <div class="flex flex-col gap-3">
        {#each gamesStore.games as game (game.id)}
          <GameCard {game} />
        {/each}
      </div>
    {:else}
      <!-- History: Simpler cards -->
      <div class="flex flex-col gap-2">
        {#each gamesStore.games as game (game.id)}
          <a
            href="/games/{game.id}"
            class="flex items-center justify-between bg-white rounded-lg border border-gray-100 px-4 py-3 hover:shadow-sm transition-all"
          >
            <div>
              <p class="text-sm font-medium text-gray-900">{formatShortDate(game.date)}</p>
              <p class="text-xs text-gray-500">{game.location}</p>
            </div>
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                {formatFormat(game.format)}
              </span>
              <span class="text-xs text-gray-400">{game.confirmedCount} players</span>
              {#if game.status === 'cancelled'}
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                  Cancelled
                </span>
              {/if}
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </div>
</div>
