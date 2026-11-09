<script lang="ts">
  import type { ConfirmedPlayer, WaitlistedPlayer } from '$lib/api/client';
  import Avatar from '$lib/components/Avatar.svelte';

  let { confirmed, waitlisted, maxPlayers, isAdmin = false, onRemove, removingId = null }: {
    confirmed: ConfirmedPlayer[];
    waitlisted: WaitlistedPlayer[];
    maxPlayers: number;
    /** Admins get a remove button on every row, for undoing mistaken sign-ups. */
    isAdmin?: boolean;
    onRemove?: (player: { id: number; displayName: string }) => void;
    removingId?: number | null;
  } = $props();

  let emptySlots = $derived(Math.max(0, maxPlayers - confirmed.length));
</script>

{#snippet removeButton(player: { id: number; displayName: string })}
  <button
    onclick={() => onRemove?.(player)}
    disabled={removingId === player.id}
    aria-label="Quitar a {player.displayName}"
    title="Quitar del partido"
    class="shrink-0 p-1 -mr-1 rounded text-gray-300 dark:text-gray-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors disabled:opacity-40"
  >
    {#if removingId === player.id}
      <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"/>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"/>
      </svg>
    {:else}
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M6 18L18 6M6 6l12 12"/>
      </svg>
    {/if}
  </button>
{/snippet}

<!-- Confirmed section -->
<div class="mb-6">
  <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
    Confirmados ({confirmed.length}/{maxPlayers})
  </h3>
  <div class="space-y-1.5">
    {#each confirmed as player, i}
      <div class="flex items-center gap-3 py-2 px-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700">
        <span class="text-xs font-medium text-gray-400 dark:text-gray-500 w-5 text-right">{i + 1}</span>
        <Avatar src={player.avatarUrl} name={player.displayName}
          class="w-7 h-7 rounded-full object-cover"
          fallbackClass="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-700 text-xs font-medium text-gray-600 dark:text-gray-400" />
        <span class="text-sm text-gray-900 dark:text-gray-100 flex-1">{player.displayName}</span>
        {#if player.bringingBall}
          <span title="Trae balón" class="text-base leading-none" role="img" aria-label="Trae balón">⚽</span>
        {/if}
        {#if isAdmin && onRemove}
          {@render removeButton(player)}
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
          <Avatar src={player.avatarUrl} name={player.displayName}
            class="w-7 h-7 rounded-full object-cover"
            fallbackClass="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-900 text-xs font-medium text-amber-700 dark:text-amber-400" />
          <span class="text-sm text-gray-900 dark:text-gray-100 flex-1">{player.displayName}</span>
          {#if isAdmin && onRemove}
            {@render removeButton(player)}
          {/if}
        </div>
      {/each}
    </div>
  </div>
{/if}
