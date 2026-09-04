import { api, type User } from '$lib/api/client';
import { hasAdminAccess, isOwnerRole } from '$lib/auth/roles';

let user = $state<User | null>(null);
let loading = $state(true);
let error = $state<string | null>(null);
let initialized = $state(false);

export const authStore = {
  get user() { return user; },
  get loading() { return loading; },
  get initialized() { return initialized; },
  get error() { return error; },
  get isAdmin() { return hasAdminAccess(user?.role); },
  get isOwner() { return isOwnerRole(user?.role); },
  get isVerified() { return user?.emailVerified === true || user?.googleId != null; },

  async checkSession() {
    if (initialized) return;
    loading = true;
    error = null;
    try {
      const u = await api.getMe();
      user = u;
    } catch {
      user = null;
    } finally {
      loading = false;
      initialized = true;
    }
  },

  async login(email: string, password: string) {
    loading = true;
    error = null;
    try {
      const result = await api.login(email, password);
      user = result.user;
      return result.user;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Login failed';
      throw e;
    } finally {
      loading = false;
    }
  },

  async register(email: string, password: string, displayName: string, inviteToken?: string) {
    loading = true;
    error = null;
    try {
      const result = await api.register({ email, password, displayName, inviteToken });
      return result;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Registration failed';
      throw e;
    } finally {
      loading = false;
    }
  },

  async logout() {
    try {
      await api.logout();
    } finally {
      user = null;
    }
  },

  clearError() {
    error = null;
  }
};

// Keep backward compatibility with existing code that uses getAuth/initAuth
export function getAuth() {
  return authStore;
}

export async function initAuth() {
  return authStore.checkSession();
}

export function setUser(u: User | null) {
  user = u;
}
