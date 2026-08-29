<script lang="ts">
  import type { NextScheduled } from '$lib/api/client';
  import { formatGameDate, formatFormat, formatCategory } from '$lib/utils/format';
  import { format, isSameDay, addDays, parseISO } from 'date-fns';
  import { es } from 'date-fns/locale';

  let { preview }: { preview: NextScheduled } = $props();

  // "Se abre ..." copy, relative to today. Never promises a time in the past:
  // if the opening moment has passed but no game exists yet (e.g. the server
  // restarted and the hourly scheduler has not ticked), say "en breve".
  const opensLabel = $derived.by(() => {
    const opens = parseISO(preview.opensAt);
    const now = new Date();

    if (opens.getTime() <= now.getTime()) return 'Se abre en breve';

    const hhmm = format(opens, 'HH:mm');

    if (isSameDay(opens, now)) return `Se abre hoy a las ${hhmm}`;
    if (isSameDay(opens, addDays(now, 1))) return `Se abre mañana a las ${hhmm}`;

    const weekday = format(opens, 'EEEE', { locale: es });
    return `Se abre el ${weekday} a las ${hhmm}`;
  });
</script>

<div
  class="bg-white/60 dark:bg-gray-800/40 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 p-4"
>
  <!-- Header: Date + badges -->
  <div class="flex items-start justify-between mb-3">
    <div>
      <p class="text-sm font-semibold text-gray-500 dark:text-gray-400">
        {formatGameDate(preview.gameDate)}
      </p>
      <p class="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{preview.location}</p>
    </div>
    <div class="flex gap-1.5 flex-shrink-0">
      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-600">
        {formatFormat(preview.format)}
      </span>
      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
        {formatCategory(preview.category)}
      </span>
    </div>
  </div>

  <!-- Opening time -->
  <div class="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 italic">
    <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span>{opensLabel}</span>
  </div>
</div>
