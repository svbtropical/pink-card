import { describe, it, expect } from 'vitest';
import { hasAdminAccess, isOwnerRole } from './roles';

describe('hasAdminAccess', () => {
  it('grants admin access to admins', () => {
    expect(hasAdminAccess('admin')).toBe(true);
  });

  it('grants admin access to owners, who outrank admins', () => {
    expect(hasAdminAccess('owner')).toBe(true);
  });

  it('denies admin access to players', () => {
    expect(hasAdminAccess('player')).toBe(false);
  });

  it('denies admin access when the role is missing', () => {
    expect(hasAdminAccess(undefined)).toBe(false);
  });
});

describe('isOwnerRole', () => {
  it('is true only for owners', () => {
    expect(isOwnerRole('owner')).toBe(true);
  });

  it('is false for admins', () => {
    expect(isOwnerRole('admin')).toBe(false);
  });

  it('is false when the role is missing', () => {
    expect(isOwnerRole(undefined)).toBe(false);
  });
});
