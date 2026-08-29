import { api, type NextScheduled } from '$lib/api/client';

let previews = $state<NextScheduled[]>([]);

// Preview loading is best-effort: a failure here must never take down the
// real games list, so swallow the error and render nothing.
async function load() {
  try {
    previews = await api.getNextScheduled();
  } catch {
    previews = [];
  }
}

export const previewsStore = {
  get previews() { return previews; },

  async load() {
    return load();
  },
};
