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

<div class="min-h-screen bg-gray-50">
  <div class="max-w-lg mx-auto px-4 py-6">
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-xl font-bold text-gray-900">Partidos</h1>
      {#if authStore.isAdmin}
        <a
          href="/admin/games"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors"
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
    <div class="flex bg-gray-100 rounded-lg p-1 mb-6">
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'upcoming'
            ? 'bg-white text-gray-900 shadow-sm'
            : 'text-gray-500 hover:text-gray-700'}"
        onclick={() => gamesStore.setActiveTab('upcoming')}
      >
        Próximos
      </button>
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'history'
            ? 'bg-white text-gray-900 shadow-sm'
            : 'text-gray-500 hover:text-gray-700'}"
        onclick={() => gamesStore.setActiveTab('history')}
      >
        Historial
      </button>
      <button
        class="flex-1 py-2 text-sm font-medium rounded-md transition-colors
          {gamesStore.activeTab === 'rankings'
            ? 'bg-white text-gray-900 shadow-sm'
            : 'text-gray-500 hover:text-gray-700'}"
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
        <p class="text-red-500 text-sm mb-3">{gamesStore.error}</p>
        <button
          class="text-sm text-green-600 hover:text-green-700 font-medium"
          onclick={() => gamesStore.refresh()}
        >
          Reintentar
        </button>
      </div>
    {:else if gamesStore.games.length === 0}
      <div class="text-center py-12">
        <p class="text-gray-400 text-sm">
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
            class="flex items-center justify-between bg-white rounded-lg border border-gray-100 px-4 py-3 hover:shadow-sm transition-all"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="text-sm font-medium text-gray-900">{formatShortDate(game.date)}</p>
                {#if game.scoreHome !== null && game.scoreAway !== null}
                  {#if game.category === 'training'}
                    {#if game.captainHomeName}
                      <span class="text-xs text-green-700 font-medium">{game.captainHomeName}</span>
                    {/if}
                    <span class="text-sm font-semibold text-gray-700">{game.scoreHome} - {game.scoreAway}</span>
                    {#if game.captainAwayName}
                      <span class="text-xs text-red-600 font-medium">{game.captainAwayName}</span>
                    {/if}
                  {:else}
                    <span class="text-sm font-semibold text-gray-700">{game.scoreHome} - {game.scoreAway}</span>
                    {#if game.result === 'W'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700">V</span>
                    {:else if game.result === 'D'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-200 text-gray-600">E</span>
                    {:else if game.result === 'L'}
                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">D</span>
                    {/if}
                  {/if}
                {/if}
              </div>
              <div class="flex items-center gap-2 mt-0.5">
                <p class="text-xs text-gray-500 truncate">{game.location}</p>
                {#if game.mvpWinnerName}
                  <span class="text-xs text-purple-600 flex-shrink-0">MVP: {game.mvpWinnerName}</span>
                {/if}
              </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0 ml-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                {formatFormat(game.format)}
              </span>
              {#if game.status === 'cancelled'}
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                  Cancelado
                </span>
              {:else if game.currentUserHasStats === false && game.status === 'completed'}
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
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
