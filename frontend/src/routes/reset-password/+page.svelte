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
      errorMsg = 'Please enter your email address';
      return;
    }
    requestSubmitting = true;
    try {
      await api.requestPasswordReset(requestEmail);
      requestSent = true;
      showToast('If an account exists with that email, a reset link has been sent.', 'info');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Failed to send reset email';
    } finally {
      requestSubmitting = false;
    }
  }

  async function handleResetPassword(e: Event) {
    e.preventDefault();
    errorMsg = '';

    if (newPassword.length < 8) {
      errorMsg = 'Password must be at least 8 characters';
      return;
    }
    if (newPassword !== confirmPassword) {
      errorMsg = 'Passwords do not match';
      return;
    }
    if (!token) {
      errorMsg = 'Missing reset token';
      return;
    }

    resetSubmitting = true;
    try {
      await api.resetPassword(token, newPassword);
      resetSuccess = true;
      showToast('Password updated successfully!', 'success');
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Password reset failed';
    } finally {
      resetSubmitting = false;
    }
  }
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50 px-4">
  <div class="w-full max-w-md">
    <div class="bg-white rounded-xl shadow-md p-8">

      {#if token}
        <!-- Reset password mode (has token) -->
        {#if resetSuccess}
          <div class="text-center">
            <svg class="w-16 h-16 mx-auto text-green-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <h1 class="text-2xl font-bold text-gray-900 mb-2">Password Updated!</h1>
            <p class="text-gray-600 mb-6">Your password has been reset. You can now log in with your new password.</p>
            <a
              href="/login"
              class="inline-block px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors"
            >
              Go to Login
            </a>
          </div>
        {:else}
          <h1 class="text-2xl font-bold text-center text-gray-900 mb-6">Set New Password</h1>

          <form onsubmit={handleResetPassword} class="space-y-4">
            {#if errorMsg}
              <div class="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">
                {errorMsg}
              </div>
            {/if}

            <div>
              <label for="newPassword" class="block text-sm font-medium text-gray-700 mb-1">New Password</label>
              <input
                id="newPassword"
                type="password"
                bind:value={newPassword}
                required
                minlength="8"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="Min 8 characters"
              />
            </div>

            <div>
              <label for="confirmPassword" class="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
              <input
                id="confirmPassword"
                type="password"
                bind:value={confirmPassword}
                required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="Repeat your password"
              />
            </div>

            <button
              type="submit"
              disabled={resetSubmitting}
              class="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if resetSubmitting}
                <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              {/if}
              Reset Password
            </button>
          </form>
        {/if}

      {:else}
        <!-- Request reset mode (no token) -->
        {#if requestSent}
          <div class="text-center">
            <svg class="w-16 h-16 mx-auto text-green-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
            </svg>
            <h1 class="text-2xl font-bold text-gray-900 mb-2">Check Your Email</h1>
            <p class="text-gray-600 mb-6">If an account exists with that email, we've sent a password reset link.</p>
            <a
              href="/login"
              class="text-green-600 font-medium hover:text-green-700"
            >
              Back to Login
            </a>
          </div>
        {:else}
          <h1 class="text-2xl font-bold text-center text-gray-900 mb-2">Forgot Password?</h1>
          <p class="text-center text-gray-600 mb-6">Enter your email and we'll send you a reset link.</p>

          <form onsubmit={handleRequestReset} class="space-y-4">
            {#if errorMsg}
              <div class="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">
                {errorMsg}
              </div>
            {/if}

            <div>
              <label for="email" class="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                id="email"
                type="email"
                bind:value={requestEmail}
                required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="your@email.com"
              />
            </div>

            <button
              type="submit"
              disabled={requestSubmitting}
              class="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if requestSubmitting}
                <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              {/if}
              Send Reset Link
            </button>
          </form>

          <div class="mt-6 text-center">
            <a href="/login" class="text-sm text-green-600 hover:text-green-700">Back to Login</a>
          </div>
        {/if}
      {/if}

    </div>
  </div>
</div>
