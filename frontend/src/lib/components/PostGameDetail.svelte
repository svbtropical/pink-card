<script lang="ts">
  import { tick } from 'svelte';
  import type { GameDetail, GameStats } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import ScoreEntry from '$lib/components/ScoreEntry.svelte';
  import GoalEntry from '$lib/components/GoalEntry.svelte';
  import MvpVoting from '$lib/components/MvpVoting.svelte';
  import MatchStoryCard from '$lib/components/MatchStoryCard.svelte';
  import { canShareResult, toStoryCardProps, pickMvpName, type StoryCardProps } from '$lib/share/storyData';
  import { buildCaption } from '$lib/share/caption';
  import { generateStoryImage } from '$lib/share/generateStoryImage';
  import { shareResult } from '$lib/share/shareImage';
  import { showToast } from '$lib/components/Toast.svelte';
  import shareLogo from '../../images/7853199.png';
  import { formatShortDate, formatFormat, formatCategory } from '$lib/utils/format';

  let { game, stats, loading, onRefresh }: {
    game: GameDetail;
    stats: GameStats | null;
    loading: boolean;
    onRefresh: () => void;
  } = $props();

  let currentUserId = $derived(authStore.user?.id ?? 0);
  let isAdmin = $derived(authStore.isAdmin);

  let sharing = $state(false);
  let captureEl = $state<HTMLElement | undefined>();
  let cardProps = $state<StoryCardProps | null>(null);

  async function handleShareResult() {
    if (sharing) return;
    sharing = true;
    cardProps = toStoryCardProps(game, pickMvpName(stats?.mvpWinners ?? []));
    await tick(); // mount the off-screen card
    try {
      if (!captureEl) throw new Error('capture node missing');
      const blob = await generateStoryImage(captureEl);
      const outcome = await shareResult({
        blob,
        filename: `pinkcard-partido-${game.id}.png`,
        caption: buildCaption(cardProps),
      });
      if (outcome === 'shared') showToast('¡Listo para compartir!', 'success');
      else if (outcome === 'downloaded') showToast('Imagen descargada — súbela a Instagram', 'success');
      // 'cancelled' → no toast
    } catch (e) {
      console.error('share result failed', e);
      showToast('No se pudo generar la imagen', 'error');
    } finally {
      cardProps = null;
      sharing = false;
    }
  }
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

      {#if canShareResult(game)}
        <button
          onclick={handleShareResult}
          disabled={sharing}
          class="w-full mt-4 py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if sharing}
            <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            Generando…
          {:else}
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" y1="6.5" x2="17.5" y2="6.5" />
            </svg>
            Compartir resultado
          {/if}
        </button>
      {/if}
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

{#if cardProps}
  <div style="position:fixed; left:-99999px; top:0; width:360px; pointer-events:none; opacity:1; z-index:-1;" aria-hidden="true">
    <div bind:this={captureEl}>
      <MatchStoryCard
        scoreHome={cardProps.scoreHome}
        scoreAway={cardProps.scoreAway}
        teamHome={cardProps.teamHome}
        teamAway={cardProps.teamAway}
        format={cardProps.format}
        dateLabel={cardProps.dateLabel}
        typeLabel={cardProps.typeLabel}
        mvpName={cardProps.mvpName}
        logoSrc={shareLogo}
      />
    </div>
  </div>
{/if}
