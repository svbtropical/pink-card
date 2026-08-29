<script lang="ts">
  import '../app.css';
  import { authStore } from '$lib/stores/auth.svelte';
  import { themeStore } from '$lib/stores/theme.svelte';
  import Toast from '$lib/components/Toast.svelte';
  import NavBar from '$lib/components/NavBar.svelte';
  import flagImg from '../images/flag-pride.png';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  let { children } = $props();

  const publicPaths = ['/login', '/register', '/verify-email', '/reset-password', '/unsubscribe', '/privacidad'];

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

{#if !authStore.initialized}
  <div class="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-transparent">
    <div class="flex flex-col items-center gap-3">
      <div class="w-8 h-8 border-4 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
      <p class="text-gray-500 text-sm">Cargando...</p>
    </div>
  </div>
{:else}
  <div class="min-h-screen flex flex-col bg-gray-50 dark:bg-transparent">
    {#if showNavbar}
      <NavBar />
    {/if}
    <main class="flex-1 {showNavbar ? 'pt-2 pb-16' : ''}">
      {@render children()}
    </main>
    {#if showNavbar}
      <footer class="fixed bottom-0 inset-x-0 z-40 border-t border-gray-200 dark:border-gray-700 bg-gray-50/95 dark:bg-gray-900/85 backdrop-blur-sm">
        <div class="px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <span class="flex items-center gap-3 min-w-0">
            <span class="text-sm font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">GMadrid Fútbol Sala</span>
            <a href="/privacidad" class="text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 whitespace-nowrap">Privacidad</a>
          </span>
          <span class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
            Play with Pride
            <img src={flagImg} alt="Orgullo LGBTQ+" class="h-5 w-auto object-contain rounded-sm" />
          </span>
        </div>
      </footer>
    {/if}
  </div>
{/if}

<Toast />
