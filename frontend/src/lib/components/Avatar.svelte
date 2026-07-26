<script lang="ts">
  // Renders a user's avatar image, falling back to their initial when the
  // image is missing or fails to load (e.g. a Gravatar with d=404 for an
  // address that has no Gravatar set). `class` styles the <img>; `fallbackClass`
  // styles the initials circle — pass the same size/shape classes to both.
  let {
    src,
    name,
    class: imgClass = '',
    fallbackClass = '',
  }: {
    src?: string | null;
    name?: string | null;
    class?: string;
    fallbackClass?: string;
  } = $props();

  let failed = $state(false);
  const initial = $derived((name ?? '').trim().charAt(0).toUpperCase() || '?');

  // Reset the error state when the source changes (reused list instances).
  $effect(() => {
    src;
    failed = false;
  });
</script>

{#if src && !failed}
  <img {src} alt={name ?? ''} class={imgClass} onerror={() => (failed = true)} />
{:else}
  <div class="flex items-center justify-center {fallbackClass}">{initial}</div>
{/if}
