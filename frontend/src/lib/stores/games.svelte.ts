import { api, type Game } from '$lib/api/client';

let games = $state<Game[]>([]);
let loading = $state(false);
let error = $state<string | null>(null);
let activeTab = $state<'upcoming' | 'history' | 'rankings'>('upcoming');

async function fetchGames(status: 'upcoming' | 'past') {
  loading = true;
  error = null;
  try {
    const result = await api.getGames(status);
    games = result;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Failed to load games';
    games = [];
  } finally {
    loading = false;
  }
}

export const gamesStore = {
  get games() { return games; },
  get loading() { return loading; },
  get error() { return error; },
  get activeTab() { return activeTab; },

  setActiveTab(tab: 'upcoming' | 'history' | 'rankings') {
    activeTab = tab;
  },

  async fetchGames(status: 'upcoming' | 'past') {
    return fetchGames(status);
  },

  async refresh() {
    const status = activeTab === 'upcoming' ? 'upcoming' : 'past';
    return fetchGames(status);
  },
};
