import { api, type User } from '$lib/api/client';

interface AuthState {
  user: User | null;
  loading: boolean;
  initialized: boolean;
}

let authState = $state<AuthState>({
  user: null,
  loading: true,
  initialized: false,
});

export function getAuth() {
  return authState;
}

export async function initAuth() {
  if (authState.initialized) return;
  authState.loading = true;
  try {
    const user = await api.getMe();
    authState.user = user;
  } catch {
    authState.user = null;
  } finally {
    authState.loading = false;
    authState.initialized = true;
  }
}

export function setUser(user: User | null) {
  authState.user = user;
}
