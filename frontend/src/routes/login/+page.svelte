<script lang="ts">
  import { authStore } from '$lib/stores/auth.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { showToast } from '$lib/components/Toast.svelte';
  import logoImg from '../../images/7853199.png';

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

  // Surface a failed Google sign-in (callback redirects to /login?error=google)
  $effect(() => {
    if ($page.url.searchParams.get('error') === 'google') {
      errorMsg = 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.';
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
      <!-- Brand lockup -->
      <div class="flex flex-col items-center gap-2 mb-6">
        <div class="w-20 h-20 rounded-3xl flex items-center justify-center bg-gradient-to-b from-blush-50 to-blush-100 dark:from-[#3a2130] dark:to-[#2b1a24] shadow-sm">
          <img src={logoImg} alt="Pink Card" class="w-14 h-14 object-contain" />
        </div>
        <div class="text-2xl font-extrabold tracking-tight leading-none">
          <span class="text-gray-900 dark:text-gray-100">Pink</span> <span class="text-blush-600 dark:text-blush-400">Card</span>
        </div>
        <div class="text-[11px] text-gray-400 dark:text-gray-500">GMadrid Fútbol Sala</div>
      </div>

      <h1 class="text-xl font-bold text-center text-gray-900 dark:text-gray-100 mb-6">Iniciar sesión</h1>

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

      <!-- Divider -->
      <div class="flex items-center gap-3 my-5">
        <div class="flex-1 h-px bg-gray-200 dark:bg-gray-700"></div>
        <span class="text-xs text-gray-400 dark:text-gray-500">o</span>
        <div class="flex-1 h-px bg-gray-200 dark:bg-gray-700"></div>
      </div>

      <!-- Google sign-in (full-page navigation to the OAuth flow) -->
      <a
        href="/api/auth/google"
        class="w-full py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-medium hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors flex items-center justify-center gap-2.5"
      >
        <svg class="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1-.34-2.1c0-.73.13-1.44.34-2.1V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
        </svg>
        Continuar con Google
      </a>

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
