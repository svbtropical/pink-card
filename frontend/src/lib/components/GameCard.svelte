<script lang="ts">
  import type { Game } from '$lib/api/client';
  import ProgressBar from './ProgressBar.svelte';
  import { formatGameDate, formatFormat, formatCategory, getMinPlayers } from '$lib/utils/format';

  let { game, skeleton = false }: { game?: Game; skeleton?: boolean } = $props();
</script>

{#if skeleton}
  <!-- Loading skeleton -->
  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4 animate-pulse">
    <div class="flex items-start justify-between mb-3">
      <div>
        <div class="h-4 bg-gray-200 rounded w-40 mb-2"></div>
        <div class="h-3 bg-gray-200 rounded w-28"></div>
      </div>
      <div class="flex gap-1.5">
        <div class="h-5 bg-gray-200 rounded-full w-10"></div>
        <div class="h-5 bg-gray-200 rounded-full w-16"></div>
      </div>
    </div>
    <div class="mb-3">
      <div class="h-2 bg-gray-200 rounded-full w-full mb-2"></div>
      <div class="flex justify-between">
        <div class="h-3 bg-gray-200 rounded w-20"></div>
        <div class="h-3 bg-gray-200 rounded w-10"></div>
      </div>
    </div>
    <div class="flex items-center justify-between">
      <div class="flex -space-x-2">
        <div class="w-7 h-7 bg-gray-200 rounded-full"></div>
        <div class="w-7 h-7 bg-gray-200 rounded-full"></div>
        <div class="w-7 h-7 bg-gray-200 rounded-full"></div>
      </div>
      <div class="h-4 bg-gray-200 rounded w-8"></div>
    </div>
  </div>
{:else if game}
  <a
    href="/games/{game.id}"
    class="block bg-white rounded-xl shadow-sm border border-gray-100 p-4 hover:shadow-md hover:border-gray-200 transition-all duration-200 cursor-pointer"
  >
    <!-- Header: Date + badges -->
    <div class="flex items-start justify-between mb-3">
      <div>
        <p class="text-sm font-semibold text-gray-900">{formatGameDate(game.date)}</p>
        <p class="text-xs text-gray-500 mt-0.5">{game.location}</p>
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
            <div class="w-7 h-7 rounded-full bg-green-100 border-2 border-white flex items-center justify-center">
              <span class="text-[10px] font-medium text-green-700">{i + 1}</span>
            </div>
          {/each}
          {#if game.confirmedCount > 4}
            <div class="w-7 h-7 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center">
              <span class="text-[10px] font-medium text-gray-500">+{game.confirmedCount - 4}</span>
            </div>
          {/if}
        {:else}
          <span class="text-xs text-gray-400">Sin jugadores aún</span>
        {/if}
      </div>

      <!-- Ball count indicator -->
      {#if game.confirmedCount > 0}
        <div class="flex items-center gap-1 text-xs text-gray-500" title="Balones confirmados">
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 2 C12 2, 7 7, 7 12 C7 17, 12 22, 12 22"/>
            <path d="M12 2 C12 2, 17 7, 17 12 C17 17, 12 22, 12 22"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
          </svg>
        </div>
      {/if}
    </div>
  </a>
{/if}
