<script lang="ts">
  import '../app.css';
  import { authStore } from '$lib/stores/auth.svelte';
  import { themeStore } from '$lib/stores/theme.svelte';
  import Toast from '$lib/components/Toast.svelte';
  import NavBar from '$lib/components/NavBar.svelte';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  let { children } = $props();

  const publicPaths = ['/login', '/register', '/verify-email', '/reset-password', '/unsubscribe'];

  function isAuthPage(pathname: string): boolean {
    return publicPaths.some(p => pathname.startsWith(p));
  }

  onMount(() => {
    themeStore.init();
    authStore.checkSession();
  });

  $effect(() => {
    if (!authStore.loading && !authStore.user) {
      const currentPath = $page.url.pathname;
      const isPublic = isAuthPage(currentPath);
      if (!isPublic && currentPath !== '/') {
        goto('/login');
      }
    }
  });

  const showNavbar = $derived(authStore.user && !isAuthPage($page.url.pathname));
</script>

{#if authStore.loading}
  <div class="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
    <div class="flex flex-col items-center gap-3">
      <div class="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin"></div>
      <p class="text-gray-500 text-sm">Cargando...</p>
    </div>
  </div>
{:else}
  <div class="min-h-screen bg-gray-50 dark:bg-gray-900">
    {#if showNavbar}
      <NavBar />
    {/if}
    <main class={showNavbar ? 'pt-2' : ''}>
      {@render children()}
    </main>
  </div>
{/if}

<Toast />
