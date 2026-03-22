<script lang="ts">
  import { gamesStore } from '$lib/stores/games.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import RankingsView from '$lib/components/RankingsView.svelte';
  import SchedulePanel from '$lib/components/SchedulePanel.svelte';
  import { formatShortDate, formatFormat } from '$lib/utils/format';

  // Fetch games when tab changes (only for upcoming/history)
  $effect(() => {
    if (gamesStore.activeTab === 'upcoming' || gamesStore.activeTab === 'history') {
      const status = gamesStore.activeTab === 'upcoming' ? 'upcoming' : 'past';
      gamesStore.fetchGames(status);
    }
  });
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-xl font-bold text-gray-900 dark:text-gray-100">Partidos</h1>
      {#if authStore.isAdmin}
        <a
          href="/admin/games"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Crear partido
        </a>
      {/if}
    </div>

    <!-- Admin Schedule Panel -->
    {#if authStore.isAdmin}
      <SchedulePanel />
    {/if}

    <!-- Tabs -->
    <div class="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 mb-6">
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'upcoming'
            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/20'
            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}"
        onclick={() => gamesStore.setActiveTab('upcoming')}
      >
        Próximos
      </button>
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'history'
            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/20'
            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}"
        onclick={() => gamesStore.setActiveTab('history')}
      >
        Historial
      </button>
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'rankings'
            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/20'
            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}"
        onclick={() => gamesStore.setActiveTab('rankings')}
      >
        Clasificación
      </button>
    </div>

    <!-- Content -->
    {#if gamesStore.activeTab === 'rankings'}
      <RankingsView />
    {:else if gamesStore.loading}
      <!-- Loading skeletons -->
      <div class="flex flex-col gap-3">
        <GameCard skeleton={true} />
        <GameCard skeleton={true} />
        <GameCard skeleton={true} />
      </div>
    {:else if gamesStore.error}
      <div class="text-center py-12">
        <p class="text-red-500 dark:text-red-400 text-sm mb-3">{gamesStore.error}</p>
        <button
          class="text-sm text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 font-medium"
          onclick={() => gamesStore.refresh()}
        >
          Reintentar
        </button>
      </div>
    {:else if gamesStore.games.length === 0}
      <div class="text-center py-12">
        <p class="text-gray-400 dark:text-gray-500 text-sm">
          {gamesStore.activeTab === 'upcoming'
            ? 'No hay partidos próximos'
            : 'No hay partidos anteriores'}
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
      <!-- History: Enhanced cards with score, result, MVP, and stats nudge -->
      <div class="flex flex-col gap-2">
        {#each gamesStore.games as game (game.id)}
          <a
            href="/games/{game.id}"
            class="flex items-center justify-between bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 px-4 py-3 hover:shadow-sm dark:hover:shadow-gray-900/20 transition-all"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="text-sm font-medium text-gray-900 dark:text-gray-100">{formatShortDate(game.date)}</p>
                {#if game.scoreHome !== null && game.scoreAway !== null}
                  {#if game.category === 'training'}
                    {#if game.captainHomeName}
                      <span class="text-xs text-green-700 dark:text-green-400 font-medium">{game.captainHomeName}</span>
                    {/if}
                    <span class="text-sm font-semibold text-gray-700 dark:text-gray-300">{game.scoreHome} - {game.scoreAway}</span>
                    {#if game.captainAwayName}
                      <span class="text-xs text-red-600 dark:text-red-400 font-medium">{game.captainAwayName}</span>
                    {/if}
                  {:else}
                    <span class="text-sm font-semibold text-gray-700 dark:text-gray-300">{game.scoreHome} - {game.scoreAway}</span>
                    {#if game.result === 'W'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400">V</span>
                    {:else if game.result === 'D'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-400">E</span>
                    {:else if game.result === 'L'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400">D</span>
                    {/if}
                  {/if}
                {/if}
              </div>
              <div class="flex items-center gap-2 mt-0.5">
                <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{game.location}</p>
                {#if game.mvpWinnerName}
                  <span class="text-xs text-purple-600 dark:text-purple-400 flex-shrink-0">MVP: {game.mvpWinnerName}</span>
                {/if}
              </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0 ml-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-400">
                {formatFormat(game.format)}
              </span>
              {#if game.status === 'cancelled'}
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400">
                  Cancelado
                </span>
              {:else if game.currentUserHasStats === false && game.status === 'completed'}
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400">
                  Registra tus stats
                </span>
              {/if}
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </div>
</div>
