<script lang="ts">
  import { gamesStore } from '$lib/stores/games.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import RankingsView from '$lib/components/RankingsView.svelte';
  import SchedulePanel from '$lib/components/SchedulePanel.svelte';
  import SanctionBanner from '$lib/components/SanctionBanner.svelte';
  import NextGamePreview from '$lib/components/NextGamePreview.svelte';
  import { api, type NextScheduled } from '$lib/api/client';
  import { formatShortDate, formatFormat } from '$lib/utils/format';

  // Fetch games when tab changes (only for upcoming/history)
  $effect(() => {
    if (gamesStore.activeTab === 'upcoming' || gamesStore.activeTab === 'history') {
      const status = gamesStore.activeTab === 'upcoming' ? 'upcoming' : 'past';
      gamesStore.fetchGames(status);
    }
  });

  let previews = $state<NextScheduled[]>([]);

  // Preview loading is best-effort: a failure here must never take down the
  // real games list, so swallow the error and render nothing.
  $effect(() => {
    if (gamesStore.activeTab !== 'upcoming') return;
    api.getNextScheduled()
      .then((rows) => { previews = rows; })
      .catch(() => { previews = []; });
  });
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <SanctionBanner />

    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-xl font-bold text-gray-900 dark:text-gray-100">Partidos</h1>
      {#if authStore.isAdmin}
        <a
          href="/admin/games"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blush-600 dark:bg-blush-700 text-white text-sm font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors"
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
          class="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"
          onclick={() => gamesStore.refresh()}
        >
          Reintentar
        </button>
      </div>
    {:else if gamesStore.games.length === 0 && !(gamesStore.activeTab === 'upcoming' && previews.length > 0)}
      <div class="text-center py-12">
        <p class="text-gray-400 dark:text-gray-500 text-sm">
          {gamesStore.activeTab === 'upcoming'
            ? 'No hay partidos próximos'
            : 'No hay partidos anteriores'}
        </p>
      </div>
    {:else if gamesStore.activeTab === 'upcoming'}
      <!-- Upcoming: real game cards, then previews of not-yet-open trainings -->
      <div class="flex flex-col gap-3">
        {#each gamesStore.games as game (game.id)}
          <GameCard {game} />
        {/each}
        {#each previews as preview (preview.scheduleId)}
          <NextGamePreview {preview} />
        {/each}
      </div>
    {:else}
      <!-- History: Enhanced cards with score, result, MVP, and stats nudge -->
      <div class="flex flex-col gap-2">
        {#each gamesStore.games as game (game.id)}
          <a
            href="/games/{game.id}"
            class="block bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 px-4 py-3 hover:shadow-sm dark:hover:shadow-gray-900/20 transition-all"
          >
            <div class="flex items-start justify-between gap-2">
              <!-- Result + meta (hero) -->
              <div class="min-w-0 flex-1">
                {#if game.scoreHome !== null && game.scoreAway !== null}
                  {#if game.category === 'training'}
                    <div class="flex items-baseline gap-1.5 min-w-0">
                      {#if game.captainHomeName}
                        <span class="truncate min-w-0 text-xs font-medium text-blush-600 dark:text-blush-400">{game.captainHomeName}</span>
                      {/if}
                      <span class="shrink-0 text-sm font-semibold text-gray-800 dark:text-gray-200">{game.scoreHome} - {game.scoreAway}</span>
                      {#if game.captainAwayName}
                        <span class="truncate min-w-0 text-xs font-medium text-emerald-600 dark:text-emerald-400">{game.captainAwayName}</span>
                      {/if}
                    </div>
                  {:else}
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-semibold text-gray-800 dark:text-gray-200">{game.scoreHome} - {game.scoreAway}</span>
                      {#if game.result === 'W'}
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400">V</span>
                      {:else if game.result === 'D'}
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-400">E</span>
                      {:else if game.result === 'L'}
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400">D</span>
                      {/if}
                    </div>
                  {/if}
                {:else if game.status !== 'cancelled'}
                  <span class="text-sm font-medium text-gray-400 dark:text-gray-500">Sin resultado</span>
                {/if}
                <div class="flex items-center gap-2 mt-0.5 min-w-0">
                  <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{game.location}</p>
                  {#if game.mvpWinnerName}
                    <span class="text-xs text-purple-600 dark:text-purple-400 flex-shrink-0">MVP: {game.mvpWinnerName}</span>
                  {/if}
                </div>
              </div>
              <!-- Date (small, corner) + format + status -->
              <div class="flex flex-col items-end gap-1 flex-shrink-0">
                <span class="text-[11px] leading-tight text-gray-400 dark:text-gray-500 whitespace-nowrap">{formatShortDate(game.date)}</span>
                <div class="flex items-center gap-1.5">
                  {#if game.status === 'cancelled'}
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400">
                      Cancelado
                    </span>
                  {/if}
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-info-100 dark:bg-info-900 text-info-700 dark:text-info-300 border border-info-200 dark:border-info-800">
                    {formatFormat(game.format)}
                  </span>
                </div>
                {#if game.currentUserHasStats === false && game.status === 'completed'}
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400">
                    Registra tus stats
                  </span>
                {/if}
              </div>
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </div>
</div>
