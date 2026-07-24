<script lang="ts">
  import type { TeamPlayer } from '$lib/api/client';

  let {
    teamA,
    teamB,
    ballBringerIds = new Set<number>(),
    isAdmin = false,
    gameId,
    onSwap,
  }: {
    teamA: TeamPlayer[];
    teamB: TeamPlayer[];
    ballBringerIds?: Set<number>;
    isAdmin?: boolean;
    gameId: number;
    onSwap?: (playerIdA: number, playerIdB: number) => void;
  } = $props();

  let selectedId = $state<number | null>(null);
  let selectedTeam = $state<'A' | 'B' | null>(null);

  function handlePlayerTap(playerId: number, team: 'A' | 'B') {
    if (!isAdmin || !onSwap) return;

    if (selectedId === null) {
      // First selection
      selectedId = playerId;
      selectedTeam = team;
    } else if (selectedTeam === team) {
      // Same team -- deselect
      selectedId = null;
      selectedTeam = null;
    } else {
      // Different team -- trigger swap
      onSwap(selectedId, playerId);
      selectedId = null;
      selectedTeam = null;
    }
  }

  function isSelected(playerId: number): boolean {
    return selectedId === playerId;
  }
</script>

<div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-4">
  {#if isAdmin && onSwap}
    <p class="text-xs text-gray-400 dark:text-gray-500 text-center mb-3">Toca dos jugadores para intercambiarlos</p>
  {/if}

  <div class="grid grid-cols-2 gap-3">
    <!-- Equipo A -->
    <div>
      <h4 class="text-xs sm:text-sm font-semibold text-blush-700 dark:text-blush-400 mb-2 text-center">Equipo A</h4>
      <div class="space-y-1.5">
        {#each teamA as player}
          <button
            onclick={() => handlePlayerTap(player.id, 'A')}
            disabled={!isAdmin || !onSwap}
            class="w-full flex items-center gap-1.5 sm:gap-2 py-1 sm:py-1.5 px-1.5 sm:px-2 rounded-lg text-left transition-all
              {isSelected(player.id) ? 'ring-2 ring-blush-400 bg-blush-50 dark:bg-blush-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}
              {!isAdmin ? 'cursor-default' : 'cursor-pointer'}"
          >
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover" />
            {:else}
              <div class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blush-100 dark:bg-blush-900 flex items-center justify-center">
                <span class="text-[10px] sm:text-xs font-medium text-blush-700 dark:text-blush-400">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-xs sm:text-sm text-gray-900 dark:text-gray-100 truncate">{player.displayName}</span>
            {#if ballBringerIds.has(player.id)}
              <span role="img" aria-label="Trae balón" title="Trae balón" class="text-xs leading-none flex-shrink-0">⚽</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    <!-- Equipo B -->
    <div>
      <h4 class="text-xs sm:text-sm font-semibold text-emerald-600 dark:text-emerald-400 mb-2 text-center">Equipo B</h4>
      <div class="space-y-1.5">
        {#each teamB as player}
          <button
            onclick={() => handlePlayerTap(player.id, 'B')}
            disabled={!isAdmin || !onSwap}
            class="w-full flex items-center gap-1.5 sm:gap-2 py-1 sm:py-1.5 px-1.5 sm:px-2 rounded-lg text-left transition-all
              {isSelected(player.id) ? 'ring-2 ring-emerald-400 bg-emerald-50 dark:bg-emerald-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}
              {!isAdmin ? 'cursor-default' : 'cursor-pointer'}"
          >
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover" />
            {:else}
              <div class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center">
                <span class="text-[10px] sm:text-xs font-medium text-emerald-700 dark:text-emerald-400">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-xs sm:text-sm text-gray-900 dark:text-gray-100 truncate">{player.displayName}</span>
            {#if ballBringerIds.has(player.id)}
              <span role="img" aria-label="Trae balón" title="Trae balón" class="text-xs leading-none flex-shrink-0">⚽</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>
