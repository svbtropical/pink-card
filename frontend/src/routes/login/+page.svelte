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

  async function handleSubmit() {
    errorMsg = '';
    submitting = true;
    try {
      await authStore.login(email, password);
      showToast('Sesión iniciada correctamente', 'success');
      goto('/games');
    } catch (err) {
      const raw = err instanceof Error ? err.message.toLowerCase() : '';
      if (raw.includes('verify')) {
        errorMsg = 'Debes verificar tu email antes de iniciar sesión';
      } else {
        errorMsg = 'El email o la contraseña es incorrecta';
      }
    } finally {
      submitting = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-transparent px-4">
  <div class="w-full max-w-md">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-md dark:shadow-gray-900/20 p-8">
      <h1 class="text-2xl font-bold text-center text-gray-900 dark:text-gray-100 mb-6">Iniciar sesión</h1>

      <!-- Email/Password form -->
      <form onsubmit={(e) => { e.preventDefault(); handleSubmit(); }} class="space-y-4">
        {#if errorMsg}
          <div class="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        {/if}

        <div>
          <label for="email" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Correo electrónico</label>
          <input
            id="email"
            type="email"
            bind:value={email}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
            placeholder="tu@correo.com"
          />
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contraseña</label>
          <input
            id="password"
            type="password"
            bind:value={password}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
            placeholder="Introduce tu contraseña"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          class="w-full py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if submitting}
            <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          {/if}
          Iniciar sesión
        </button>
      </form>

      <div class="mt-4 text-center">
        <a href="/reset-password" class="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">¿Olvidaste tu contraseña?</a>
      </div>

      <div class="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        ¿No tienes cuenta?
        <a href="/register" class="text-gray-500 dark:text-gray-400 font-medium hover:text-gray-700 dark:hover:text-gray-200">Regístrate</a>
      </div>
    </div>
  </div>
</div>
