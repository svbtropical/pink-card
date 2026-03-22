<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import { onMount } from 'svelte';

  let mode = $state<'pending' | 'verifying' | 'success' | 'error'>('pending');
  let errorMsg = $state('');
  let resending = $state(false);
  let resendEmail = $state('');

  // Redirect if already logged in and verified
  $effect(() => {
    if (!authStore.loading && authStore.user && authStore.isVerified) {
      goto('/games');
    }
  });

  onMount(async () => {
    const token = $page.url.searchParams.get('token');
    const pending = $page.url.searchParams.get('pending');

    if (token) {
      mode = 'verifying';
      try {
        await api.verifyEmail(token);
        mode = 'success';
        showToast('Correo verificado correctamente!', 'success');
      } catch (err) {
        mode = 'error';
        errorMsg = err instanceof Error ? err.message : 'Error en la verificacion';
      }
    } else if (pending) {
      mode = 'pending';
    }
  });

  async function handleResend() {
    if (!resendEmail.trim()) {
      errorMsg = 'Introduce tu correo electronico';
      return;
    }
    resending = true;
    errorMsg = '';
    try {
      await api.resendVerification(resendEmail);
      showToast('Correo de verificacion enviado! Revisa tu bandeja.', 'success');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Error al reenviar';
    } finally {
      resending = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
  <div class="w-full max-w-md">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-md dark:shadow-gray-900/20 p-8 text-center">

      {#if mode === 'pending'}
        <div class="mb-4">
          <svg class="w-16 h-16 mx-auto text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
          </svg>
        </div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Revisa tu correo</h1>
        <p class="text-gray-600 dark:text-gray-400 mb-6">
          Te hemos enviado un enlace de verificacion a tu correo. Haz clic en el enlace para verificar tu cuenta.
        </p>

        <div class="border-t border-gray-200 dark:border-gray-600 pt-6 mt-6">
          <p class="text-sm text-gray-500 dark:text-gray-400 mb-3">¿No recibiste el correo?</p>

          {#if errorMsg}
            <div class="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg px-4 py-3 mb-3">
              {errorMsg}
            </div>
          {/if}

          <div class="flex gap-2">
            <input
              type="email"
              bind:value={resendEmail}
              placeholder="Tu correo"
              class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
            />
            <button
              onclick={handleResend}
              disabled={resending}
              class="px-4 py-2 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
            >
              {resending ? 'Enviando...' : 'Reenviar'}
            </button>
          </div>
        </div>

      {:else if mode === 'verifying'}
        <div class="w-8 h-8 mx-auto border-4 border-green-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <h1 class="text-xl font-bold text-gray-900 dark:text-gray-100">Verificando tu correo...</h1>

      {:else if mode === 'success'}
        <div class="mb-4">
          <svg class="w-16 h-16 mx-auto text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        </div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Correo verificado!</h1>
        <p class="text-gray-600 dark:text-gray-400 mb-6">Tu correo ha sido verificado. Ya puedes iniciar sesion.</p>
        <a
          href="/login"
          class="inline-block px-6 py-3 bg-green-600 dark:bg-green-700 text-white font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors"
        >
          Ir a iniciar sesion
        </a>

      {:else if mode === 'error'}
        <div class="mb-4">
          <svg class="w-16 h-16 mx-auto text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        </div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Error en la verificacion</h1>
        <p class="text-red-600 dark:text-red-400 mb-6">{errorMsg || 'El enlace de verificacion puede haber expirado.'}</p>

        <div class="border-t border-gray-200 dark:border-gray-600 pt-6 mt-6">
          <p class="text-sm text-gray-500 dark:text-gray-400 mb-3">Solicitar un nuevo enlace de verificacion:</p>
          <div class="flex gap-2">
            <input
              type="email"
              bind:value={resendEmail}
              placeholder="Tu correo"
              class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 dark:focus:ring-green-400 focus:border-transparent"
            />
            <button
              onclick={handleResend}
              disabled={resending}
              class="px-4 py-2 bg-green-600 dark:bg-green-700 text-white text-sm font-medium rounded-lg hover:bg-green-700 dark:hover:bg-green-600 transition-colors disabled:opacity-50"
            >
              {resending ? 'Enviando...' : 'Reenviar'}
            </button>
          </div>
        </div>
      {/if}

    </div>
  </div>
</div>
