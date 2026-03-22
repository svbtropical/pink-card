<script lang="ts">
  import type { ConfirmedPlayer, WaitlistedPlayer } from '$lib/api/client';

  let { confirmed, waitlisted, maxPlayers }: {
    confirmed: ConfirmedPlayer[];
    waitlisted: WaitlistedPlayer[];
    maxPlayers: number;
  } = $props();

  let emptySlots = $derived(Math.max(0, maxPlayers - confirmed.length));
</script>

<!-- Confirmed section -->
<div class="mb-6">
  <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
    Confirmados ({confirmed.length}/{maxPlayers})
  </h3>
  <div class="space-y-1.5">
    {#each confirmed as player, i}
      <div class="flex items-center gap-3 py-2 px-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
        <span class="text-xs font-medium text-gray-400 dark:text-gray-500 w-5 text-right">{i + 1}</span>
        {#if player.avatarUrl}
          <img
            src={player.avatarUrl}
            alt={player.displayName}
            class="w-7 h-7 rounded-full object-cover"
          />
        {:else}
          <div class="w-7 h-7 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
            <span class="text-xs font-medium text-green-700 dark:text-green-400">
              {player.displayName.charAt(0).toUpperCase()}
            </span>
          </div>
        {/if}
        <span class="text-sm text-gray-900 dark:text-gray-100 flex-1">{player.displayName}</span>
        {#if player.bringingBall}
          <span title="Trae balón" class="text-amber-500">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 2 C12 2, 7 7, 7 12 C7 17, 12 22, 12 22" fill="none" stroke="white" stroke-width="1.5"/>
              <path d="M12 2 C12 2, 17 7, 17 12 C17 17, 12 22, 12 22" fill="none" stroke="white" stroke-width="1.5"/>
              <line x1="2" y1="12" x2="22" y2="12" stroke="white" stroke-width="1.5"/>
            </svg>
          </span>
        {/if}
      </div>
    {/each}

    <!-- Empty slots -->
    {#each Array(Math.min(emptySlots, 6)) as _, i}
      <div class="flex items-center gap-3 py-2 px-3 bg-gray-50 dark:bg-gray-900 rounded-lg border border-dashed border-gray-200 dark:border-gray-600">
        <span class="text-xs font-medium text-gray-300 dark:text-gray-600 w-5 text-right">{confirmed.length + i + 1}</span>
        <div class="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700"></div>
        <span class="text-sm text-gray-300 dark:text-gray-600 italic">Lugar libre</span>
      </div>
    {/each}
    {#if emptySlots > 6}
      <p class="text-xs text-gray-400 dark:text-gray-500 text-center py-1">
        +{emptySlots - 6} lugares libres más
      </p>
    {/if}
  </div>
</div>

<!-- Waitlist section (only if non-empty) -->
{#if waitlisted.length > 0}
  <div>
    <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
      En espera ({waitlisted.length})
    </h3>
    <div class="space-y-1.5">
      {#each waitlisted as player}
        <div class="flex items-center gap-3 py-2 px-3 bg-amber-50 dark:bg-amber-900/30 rounded-lg border border-amber-100 dark:border-amber-700">
          <span class="text-xs font-medium text-amber-500 w-5 text-right">
            #{player.waitlistPosition}
          </span>
          {#if player.avatarUrl}
            <img
              src={player.avatarUrl}
              alt={player.displayName}
              class="w-7 h-7 rounded-full object-cover"
            />
          {:else}
            <div class="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
              <span class="text-xs font-medium text-amber-700 dark:text-amber-400">
                {player.displayName.charAt(0).toUpperCase()}
              </span>
            </div>
          {/if}
          <span class="text-sm text-gray-900 dark:text-gray-100 flex-1">{player.displayName}</span>
        </div>
      {/each}
    </div>
  </div>
{/if}
