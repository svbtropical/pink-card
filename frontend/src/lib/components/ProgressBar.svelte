<script lang="ts">
  let { confirmedCount, minPlayers, maxPlayers }: {
    confirmedCount: number;
    minPlayers: number;
    maxPlayers: number;
  } = $props();

  let percentage = $derived(Math.min((confirmedCount / minPlayers) * 100, 100));
  let thresholdMet = $derived(confirmedCount >= minPlayers);
  let statusText = $derived(
    thresholdMet
      ? 'Mínimo alcanzado'
      : `Faltan ${minPlayers - confirmedCount}`
  );
</script>

<div class="w-full">
  <div class="flex items-center justify-between text-xs mb-1">
    <span
      class="font-medium {thresholdMet ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}"
    >
      {statusText}
    </span>
    <span class="text-gray-500 dark:text-gray-400">{confirmedCount}/{maxPlayers}</span>
  </div>
  <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2 overflow-hidden">
    <div
      class="h-full rounded-full transition-all duration-300 {thresholdMet ? 'bg-green-500' : 'bg-amber-500'}"
      style="width: {percentage}%"
    ></div>
  </div>
</div>
