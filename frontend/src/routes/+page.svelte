<script lang="ts">
  import { goto } from '$app/navigation';

  $effect(() => {
    goto('/games');
  });
</script>

<div class="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-transparent">
  <div class="flex flex-col items-center gap-3">
    <div class="w-8 h-8 border-4 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
    <p class="text-gray-500 dark:text-gray-400 text-sm">Redirigiendo...</p>
  </div>
</div>
