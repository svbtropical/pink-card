<script lang="ts">
  import { authStore } from '$lib/stores/auth.svelte';
  import { goto } from '$app/navigation';
  import { showToast } from '$lib/components/Toast.svelte';

  let email = $state('');
  let password = $state('');
  let submitting = $state(false);
  let errorMsg = $state('');

  // Redirect if already logged in
  $effect(() => {
    if (!authStore.loading && authStore.user) {
      goto('/games');
    }
  });

  async function handleSubmit(e: Event) {
    e.preventDefault();
    errorMsg = '';
    submitting = true;
    try {
      await authStore.login(email, password);
      showToast('Sesion iniciada correctamente', 'success');
      goto('/games');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Error al iniciar sesion';
    } finally {
      submitting = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
  <div class="w-full max-w-md">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-md dark:shadow-gray-900/20 p-8">
      <h1 class="text-2xl font-bold text-center text-gray-900 dark:text-gray-100 mb-6">Iniciar sesion</h1>

      <!-- Google OAuth -->
      <a
        href="/api/auth/google"
        class="flex items-center justify-center gap-3 w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
      >
        <svg class="w-5 h-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
        Iniciar sesion con Google
      </a>

      <!-- Divider -->
      <div class="flex items-center gap-3 my-6">
        <div class="flex-1 h-px bg-gray-200 dark:bg-gray-600"></div>
        <span class="text-sm text-gray-400 dark:text-gray-500">o</span>
        <div class="flex-1 h-px bg-gray-200 dark:bg-gray-600"></div>
      </div>

      <!-- Email/Password form -->
      <form onsubmit={handleSubmit} class="space-y-4">
        {#if errorMsg}
          <div class="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        {/if}

        <div>
          <label for="email" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Correo electronico</label>
          <input
            id="email"
            type="email"
            bind:value={email}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
            placeholder="tu@correo.com"
          />
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contrasena</label>
          <input
            id="password"
            type="password"
            bind:value={password}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
            placeholder="Introduce tu contrasena"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          class="w-full py-3 bg-green-600 dark:bg-green-700 text-white font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if submitting}
            <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          {/if}
          Iniciar sesion
        </button>
      </form>

      <div class="mt-4 text-center">
        <a href="/reset-password" class="text-sm text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300">¿Olvidaste tu contrasena?</a>
      </div>

      <div class="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        ¿No tienes cuenta?
        <a href="/register" class="text-green-600 dark:text-green-400 font-medium hover:text-green-700 dark:hover:text-green-300">Registrate</a>
      </div>
    </div>
  </div>
</div>
