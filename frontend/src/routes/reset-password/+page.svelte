<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';

  let token = $derived($page.url.searchParams.get('token'));

  // Request mode state
  let requestEmail = $state('');
  let requestSubmitting = $state(false);
  let requestSent = $state(false);

  // Reset mode state
  let newPassword = $state('');
  let confirmPassword = $state('');
  let resetSubmitting = $state(false);
  let resetSuccess = $state(false);

  let errorMsg = $state('');

  // Redirect if already logged in
  $effect(() => {
    if (!authStore.loading && authStore.user) {
      goto('/games');
    }
  });

  async function handleRequestReset(e: Event) {
    e.preventDefault();
    errorMsg = '';
    if (!requestEmail.trim()) {
      errorMsg = 'Introduce tu correo electrónico';
      return;
    }
    requestSubmitting = true;
    try {
      await api.requestPasswordReset(requestEmail);
      requestSent = true;
      showToast('Si existe una cuenta con ese correo, te hemos enviado un enlace.', 'info');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Error al enviar el correo de recuperacion';
    } finally {
      requestSubmitting = false;
    }
  }

  async function handleResetPassword(e: Event) {
    e.preventDefault();
    errorMsg = '';

    if (newPassword.length < 8) {
      errorMsg = 'La contraseña debe tener al menos 8 caracteres';
      return;
    }
    if (newPassword !== confirmPassword) {
      errorMsg = 'Las contraseñas no coinciden';
      return;
    }
    if (!token) {
      errorMsg = 'Falta el token de recuperacion';
      return;
    }

    resetSubmitting = true;
    try {
      await api.resetPassword(token, newPassword);
      resetSuccess = true;
      showToast('Contraseña actualizada correctamente!', 'success');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Error al restablecer la contraseña';
    } finally {
      resetSubmitting = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-transparent px-4">
  <div class="w-full max-w-md">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-md dark:shadow-gray-900/20 p-8">

      {#if token}
        <!-- Reset password mode (has token) -->
        {#if resetSuccess}
          <div class="text-center">
            <svg class="w-16 h-16 mx-auto text-green-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Contraseña actualizada!</h1>
            <p class="text-gray-600 dark:text-gray-400 mb-6">Tu contraseña ha sido restablecida. Ya puedes iniciar sesión con tu nueva contraseña.</p>
            <a
              href="/login"
              class="inline-block px-6 py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors"
            >
              Ir a iniciar sesión
            </a>
          </div>
        {:else}
          <h1 class="text-2xl font-bold text-center text-gray-900 dark:text-gray-100 mb-6">Nueva contraseña</h1>

          <form onsubmit={handleResetPassword} class="space-y-4">
            {#if errorMsg}
              <div class="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg px-4 py-3">
                {errorMsg}
              </div>
            {/if}

            <div>
              <label for="newPassword" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nueva contraseña</label>
              <input
                id="newPassword"
                type="password"
                bind:value={newPassword}
                required
                minlength="8"
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
                placeholder="Mínimo 8 caracteres"
              />
            </div>

            <div>
              <label for="confirmPassword" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Confirmar contraseña</label>
              <input
                id="confirmPassword"
                type="password"
                bind:value={confirmPassword}
                required
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
                placeholder="Repite tu contraseña"
              />
            </div>

            <button
              type="submit"
              disabled={resetSubmitting}
              class="w-full py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if resetSubmitting}
                <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              {/if}
              Restablecer contraseña
            </button>
          </form>
        {/if}

      {:else}
        <!-- Request reset mode (no token) -->
        {#if requestSent}
          <div class="text-center">
            <svg class="w-16 h-16 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
            </svg>
            <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Revisa tu correo</h1>
            <p class="text-gray-600 dark:text-gray-400 mb-6">Si existe una cuenta con ese correo, te hemos enviado un enlace para restablecer tu contraseña.</p>
            <a
              href="/login"
              class="text-gray-500 dark:text-gray-400 font-medium hover:text-gray-700 dark:hover:text-gray-200"
            >
              Volver a iniciar sesión
            </a>
          </div>
        {:else}
          <h1 class="text-2xl font-bold text-center text-gray-900 dark:text-gray-100 mb-2">¿Olvidaste tu contraseña?</h1>
          <p class="text-center text-gray-600 dark:text-gray-400 mb-6">Introduce tu correo y te enviaremos un enlace para restablecerla.</p>

          <form onsubmit={handleRequestReset} class="space-y-4">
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
                bind:value={requestEmail}
                required
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
                placeholder="tu@correo.com"
              />
            </div>

            <button
              type="submit"
              disabled={requestSubmitting}
              class="w-full py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if requestSubmitting}
                <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              {/if}
              Enviar enlace
            </button>
          </form>

          <div class="mt-6 text-center">
            <a href="/login" class="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">Volver a iniciar sesión</a>
          </div>
        {/if}
      {/if}

    </div>
  </div>
</div>
