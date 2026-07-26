<script lang="ts">
  import { api, type UserSanctions, type SanctionStatus } from '$lib/api/client';
  import { onMount } from 'svelte';

  let data = $state<(UserSanctions & { status: SanctionStatus }) | null>(null);

  onMount(async () => {
    try {
      data = await api.getMySanctions();
    } catch {
      // Fail silently -- banner is a non-critical nicety
    }
  });

  function formatDate(iso: string): string {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
</script>

{#if data?.status.isBanned && data.status.currentBan}
  {@const ban = data.status.currentBan}
  {#if ban.type === 'permanent'}
    <div class="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-md text-sm text-red-700 dark:text-red-400">
      Has sido expulsado: {ban.reason}
    </div>
  {:else if ban.type === 'time'}
    <div class="mb-4 p-3 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 rounded-md text-sm text-amber-700 dark:text-amber-400">
      Estás sancionado hasta el {ban.endAt ? formatDate(ban.endAt) : ''}: {ban.reason}
    </div>
  {:else if ban.type === 'games'}
    <div class="mb-4 p-3 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 rounded-md text-sm text-amber-700 dark:text-amber-400">
      Estás sancionado — te quedan {data.status.gamesRemaining} partidos: {ban.reason}
    </div>
  {/if}
{/if}
