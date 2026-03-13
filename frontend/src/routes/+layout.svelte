<script lang="ts">
  import { initAuth } from '$lib/stores/auth.svelte';
  import { onMount } from 'svelte';

  let { children } = $props();

  onMount(() => {
    initAuth();
  });
</script>

{@render children()}
