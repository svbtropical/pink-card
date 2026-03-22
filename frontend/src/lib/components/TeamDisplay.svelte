<script lang="ts">
  import type { TeamPlayer } from '$lib/api/client';

  let {
    teamA,
    teamB,
    isAdmin = false,
    gameId,
    onSwap,
  }: {
    teamA: TeamPlayer[];
    teamB: TeamPlayer[];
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

<div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
  {#if isAdmin && onSwap}
    <p class="text-xs text-gray-400 text-center mb-3">Toca dos jugadores para intercambiarlos</p>
  {/if}

  <div class="grid grid-cols-2 gap-3">
    <!-- Equipo A -->
    <div>
      <h4 class="text-xs sm:text-sm font-semibold text-blue-700 mb-2 text-center">Equipo A</h4>
      <div class="space-y-1.5">
        {#each teamA as player}
          <button
            onclick={() => handlePlayerTap(player.id, 'A')}
            disabled={!isAdmin || !onSwap}
            class="w-full flex items-center gap-1.5 sm:gap-2 py-1 sm:py-1.5 px-1.5 sm:px-2 rounded-lg text-left transition-all
              {isSelected(player.id) ? 'ring-2 ring-blue-400 bg-blue-50' : 'hover:bg-gray-50'}
              {!isAdmin ? 'cursor-default' : 'cursor-pointer'}"
          >
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover" />
            {:else}
              <div class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-100 flex items-center justify-center">
                <span class="text-[10px] sm:text-xs font-medium text-blue-700">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-xs sm:text-sm text-gray-900 truncate">{player.displayName}</span>
          </button>
        {/each}
      </div>
    </div>

    <!-- Equipo B -->
    <div>
      <h4 class="text-xs sm:text-sm font-semibold text-red-600 mb-2 text-center">Equipo B</h4>
      <div class="space-y-1.5">
        {#each teamB as player}
          <button
            onclick={() => handlePlayerTap(player.id, 'B')}
            disabled={!isAdmin || !onSwap}
            class="w-full flex items-center gap-1.5 sm:gap-2 py-1 sm:py-1.5 px-1.5 sm:px-2 rounded-lg text-left transition-all
              {isSelected(player.id) ? 'ring-2 ring-red-400 bg-red-50' : 'hover:bg-gray-50'}
              {!isAdmin ? 'cursor-default' : 'cursor-pointer'}"
          >
            {#if player.avatarUrl}
              <img src={player.avatarUrl} alt={player.displayName} class="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover" />
            {:else}
              <div class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-red-100 flex items-center justify-center">
                <span class="text-[10px] sm:text-xs font-medium text-red-700">{player.displayName.charAt(0).toUpperCase()}</span>
              </div>
            {/if}
            <span class="text-xs sm:text-sm text-gray-900 truncate">{player.displayName}</span>
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>
