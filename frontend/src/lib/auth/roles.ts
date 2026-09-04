export type Role = 'player' | 'admin' | 'owner';

/**
 * Owners are super-admins: every admin right, plus granting and revoking admin.
 * Mirrors hasAdminAccess in the backend's middleware/auth.ts -- both must agree
 * or the UI and the API disagree about what a user may do.
 */
export function hasAdminAccess(role: string | undefined | null): boolean {
  return role === 'admin' || role === 'owner';
}

export function isOwnerRole(role: string | undefined | null): boolean {
  return role === 'owner';
}
