<script lang="ts">
  import '../app.css';
  import { authStore } from '$lib/stores/auth.svelte';
  import Toast from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  let { children } = $props();

  const publicPaths = ['/login', '/register', '/verify-email', '/reset-password'];

  onMount(() => {
    authStore.checkSession();
  });

  $effect(() => {
    if (!authStore.loading && !authStore.user) {
      const currentPath = $page.url.pathname;
      const isPublic = publicPaths.some(p => currentPath.startsWith(p));
      if (!isPublic && currentPath !== '/') {
        goto('/login');
      }
    }
  });
</script>

{#if authStore.loading}
  <div class="flex items-center justify-center min-h-screen bg-gray-50">
    <div class="flex flex-col items-center gap-3">
      <div class="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin"></div>
      <p class="text-gray-500 text-sm">Loading...</p>
    </div>
  </div>
{:else}
  {@render children()}
{/if}

<Toast />
