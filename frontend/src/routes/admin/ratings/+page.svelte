<script lang="ts">
  import RatingManager from '$lib/components/RatingManager.svelte';
</script>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900">
  <div class="max-w-lg mx-auto px-4 py-6">
    <a href="/games" class="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver
    </a>

    <RatingManager />
  </div>
</div>
