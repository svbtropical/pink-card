import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { isAuthenticated, isAdmin, isOwner, isVerified } from '../middleware/auth.js';

function mockReqResNext(overrides: Partial<Request> = {}) {
  const req = {
    isAuthenticated: vi.fn().mockReturnValue(false),
    user: undefined,
    ...overrides,
  } as unknown as Request;

  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;

  const next = vi.fn() as NextFunction;

  return { req, res, next };
}

describe('isAuthenticated middleware', () => {
  it('returns 401 for unauthenticated requests', () => {
    const { req, res, next } = mockReqResNext();
    isAuthenticated(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next for authenticated requests', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'player', emailVerified: true } as any,
    });
    isAuthenticated(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});

describe('isAdmin middleware', () => {
  it('returns 403 for non-admin users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'player' } as any,
    });
    isAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next for admin users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'admin' } as any,
    });
    isAdmin(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('calls next for owner users, who outrank admins', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'owner' } as any,
    });
    isAdmin(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});

describe('isOwner middleware', () => {
  it('returns 403 for admin users, who may not grant admin', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'admin' } as any,
    });
    isOwner(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 403 for player users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'player' } as any,
    });
    isOwner(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 403 for unauthenticated requests', () => {
    const { req, res, next } = mockReqResNext();
    isOwner(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next for owner users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, role: 'owner' } as any,
    });
    isOwner(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});

describe('isVerified middleware', () => {
  it('passes Google users regardless of emailVerified flag', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, googleId: 'google123', emailVerified: false } as any,
    });
    isVerified(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('returns 403 for unverified email users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, googleId: null, emailVerified: false } as any,
    });
    isVerified(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('passes verified email users', () => {
    const { req, res, next } = mockReqResNext({
      isAuthenticated: vi.fn().mockReturnValue(true) as any,
      user: { id: 1, googleId: null, emailVerified: true } as any,
    });
    isVerified(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('returns 401 for unauthenticated requests', () => {
    const { req, res, next } = mockReqResNext();
    isVerified(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
