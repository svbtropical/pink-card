<script lang="ts">
  import type { Game } from '$lib/api/client';
  import ProgressBar from './ProgressBar.svelte';
  import { formatGameDate, formatFormat, formatCategory, getMinPlayers } from '$lib/utils/format';

  let { game, skeleton = false }: { game?: Game; skeleton?: boolean } = $props();
</script>

{#if skeleton}
  <!-- Loading skeleton -->
  <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4 animate-pulse">
    <div class="flex items-start justify-between mb-3">
      <div>
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-40 mb-2"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-28"></div>
      </div>
      <div class="flex gap-1.5">
        <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded-full w-10"></div>
        <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded-full w-16"></div>
      </div>
    </div>
    <div class="mb-3">
      <div class="h-2 bg-gray-200 dark:bg-gray-700 rounded-full w-full mb-2"></div>
      <div class="flex justify-between">
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-20"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-10"></div>
      </div>
    </div>
    <div class="flex items-center justify-between">
      <div class="flex -space-x-2">
        <div class="w-7 h-7 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
        <div class="w-7 h-7 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
        <div class="w-7 h-7 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
      </div>
      <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-8"></div>
    </div>
  </div>
{:else if game}
  <a
    href="/games/{game.id}"
    class="block bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4 hover:shadow-md hover:border-gray-200 dark:hover:border-gray-500 transition-all duration-200 cursor-pointer"
  >
    <!-- Header: Date + badges -->
    <div class="flex items-start justify-between mb-3">
      <div>
        <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">{formatGameDate(game.date)}</p>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{game.location}</p>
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

    <!-- Progress bar -->
    <div class="mb-3">
      <ProgressBar
        confirmedCount={game.confirmedCount}
        minPlayers={game.minPlayers ?? getMinPlayers(game.format)}
        maxPlayers={game.maxPlayers}
      />
    </div>

    <!-- Footer: Avatars + ball count -->
    <div class="flex items-center justify-between">
      <!-- Player avatars (first 4) -->
      <div class="flex -space-x-2">
        {#if game.confirmedCount > 0}
          {#each Array(Math.min(game.confirmedCount, 4)) as _, i}
            <div class="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 border-2 border-white dark:border-gray-800 flex items-center justify-center">
              <span class="text-[10px] font-medium text-gray-600 dark:text-gray-400">{i + 1}</span>
            </div>
          {/each}
          {#if game.confirmedCount > 4}
            <div class="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 border-2 border-white dark:border-gray-800 flex items-center justify-center">
              <span class="text-[10px] font-medium text-gray-500 dark:text-gray-400">+{game.confirmedCount - 4}</span>
            </div>
          {/if}
        {:else}
          <span class="text-xs text-gray-400 dark:text-gray-500">Sin jugadores aún</span>
        {/if}
      </div>

      <!-- Ball count indicator -->
      {#if game.confirmedCount > 0}
        {#if game.ballCount > 0}
          <div class="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400" title="{game.ballCount} {game.ballCount === 1 ? 'balón confirmado' : 'balones confirmados'}">
            <span class="text-sm leading-none" role="img" aria-label="Balón">⚽</span>
            <span>{game.ballCount}</span>
          </div>
        {:else}
          <div class="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400" title="Nadie trae balón todavía">
            <span class="text-sm leading-none" role="img" aria-label="Nadie trae balón">🥺</span>
          </div>
        {/if}
      {/if}
    </div>
  </a>
{/if}
