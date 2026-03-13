<script lang="ts">
  import { getAuth } from '$lib/stores/auth.svelte';

  const auth = getAuth();
</script>

<h1>Partio a do Gole</h1>

{#if auth.loading}
  <p>Loading...</p>
{:else if auth.user}
  <p>Welcome, {auth.user.displayName}!</p>
  <a href="/games">View Games</a>
{:else}
  <p>Please log in to continue.</p>
  <a href="/login">Login</a>
{/if}
