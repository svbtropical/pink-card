<script lang="ts">
  import { authStore } from '$lib/stores/auth.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { showToast } from '$lib/components/Toast.svelte';

  let displayName = $state('');
  let email = $state('');
  let password = $state('');
  let confirmPassword = $state('');
  let submitting = $state(false);
  let errorMsg = $state('');
  let acceptedPrivacy = $state(false);

  // Redirect if already logged in
  $effect(() => {
    if (!authStore.loading && authStore.user) {
      goto('/games');
    }
  });

  function validate(): string | null {
    if (!displayName.trim()) return 'El nombre es obligatorio';
    if (!email.trim()) return 'El correo electrónico es obligatorio';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Introduce un correo electrónico válido';
    if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
    if (password !== confirmPassword) return 'Las contraseñas no coinciden';
    if (!acceptedPrivacy) return 'Debes aceptar la Política de Privacidad';
    return null;
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    errorMsg = '';

    const validationError = validate();
    if (validationError) {
      errorMsg = validationError;
      return;
    }

    submitting = true;
    try {
      const inviteToken = $page.url.searchParams.get('invite') || undefined;
      await authStore.register(email, password, displayName.trim(), inviteToken);
      showToast('Registro exitoso! Revisa tu correo.', 'success');
      goto('/verify-email?pending=true');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Error al registrarse';
    } finally {
      submitting = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-transparent px-4">
  <div class="w-full max-w-md">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-md dark:shadow-gray-900/20 p-8">
      <h1 class="text-2xl font-bold text-center text-gray-900 dark:text-gray-100 mb-6">Crear cuenta</h1>

      <!-- Registration form -->
      <form onsubmit={handleSubmit} class="space-y-4">
        {#if errorMsg}
          <div class="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg px-4 py-3">
            {errorMsg}
          </div>
        {/if}

        <div>
          <label for="displayName" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre</label>
          <input
            id="displayName"
            type="text"
            bind:value={displayName}
            required
            class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
            placeholder="Tu nombre"
          />
        </div>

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

        <div class="flex items-start gap-2">
          <input
            id="acceptedPrivacy"
            type="checkbox"
            bind:checked={acceptedPrivacy}
            required
            class="mt-0.5 h-4 w-4 rounded border-gray-300 dark:border-gray-600 text-blush-600 focus:ring-blush-500"
          />
          <label for="acceptedPrivacy" class="text-sm text-gray-600 dark:text-gray-400">
            He leído y acepto la <a href="/privacidad" class="text-gray-500 dark:text-gray-400 underline hover:text-gray-700 dark:hover:text-gray-200">Política de Privacidad</a>
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting || !acceptedPrivacy}
          class="w-full py-3 bg-blush-600 dark:bg-blush-700 text-white font-medium rounded-lg hover:bg-blush-700 dark:hover:bg-blush-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if submitting}
            <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          {/if}
          Crear cuenta
        </button>
      </form>

      <div class="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        ¿Ya tienes cuenta?
        <a href="/login" class="text-gray-500 dark:text-gray-400 font-medium hover:text-gray-700 dark:hover:text-gray-200">Iniciar sesión</a>
      </div>
    </div>
  </div>
</div>
