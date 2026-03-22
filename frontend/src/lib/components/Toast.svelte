<script lang="ts" module>
  interface ToastItem {
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
    timeout: number;
  }

  let toasts = $state<ToastItem[]>([]);
  let nextId = 0;

  export function showToast(message: string, type: ToastItem['type'] = 'info', timeout = 5000) {
    const id = nextId++;
    toasts.push({ id, message, type, timeout });
    setTimeout(() => {
      removeToast(id);
    }, timeout);
  }

  function removeToast(id: number) {
    toasts = toasts.filter(t => t.id !== id);
  }
</script>

<script lang="ts">
</script>

{#if toasts.length > 0}
  <div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
    {#each toasts as toast (toast.id)}
      <div
        class="rounded-lg px-4 py-3 shadow-lg text-white text-sm flex items-center justify-between gap-3
          {toast.type === 'success' ? 'bg-green-600 dark:bg-green-700' : ''}
          {toast.type === 'error' ? 'bg-red-600 dark:bg-red-700' : ''}
          {toast.type === 'info' ? 'bg-blue-600 dark:bg-blue-700' : ''}"
        role="alert"
      >
        <span>{toast.message}</span>
        <button
          class="ml-2 text-white/80 hover:text-white font-bold text-lg leading-none"
          onclick={() => removeToast(toast.id)}
          aria-label="Cerrar"
        >
          &times;
        </button>
      </div>
    {/each}
  </div>
{/if}
