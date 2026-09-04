import { Request, Response, NextFunction } from 'express';

function checkAuth(req: Request): boolean {
  return typeof req.isAuthenticated === 'function' && req.isAuthenticated();
}

export function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (checkAuth(req) && req.user) {
    return next();
  }
  res.status(401).json({ message: 'Authentication required' });
}

/**
 * Owners are super-admins: they hold every admin right plus the ability to
 * grant and revoke admin. Anything gating on admin must accept owners too,
 * or promoting yourself to owner would lock you out of your own admin pages.
 */
export function hasAdminAccess(role: string | undefined): boolean {
  return role === 'admin' || role === 'owner';
}

export function isAdmin(req: Request, res: Response, next: NextFunction) {
  if (checkAuth(req) && hasAdminAccess(req.user?.role)) {
    return next();
  }
  res.status(403).json({ message: 'Admin access required' });
}

export function isOwner(req: Request, res: Response, next: NextFunction) {
  if (checkAuth(req) && req.user?.role === 'owner') {
    return next();
  }
  res.status(403).json({ message: 'Owner access required' });
}

export function isVerified(req: Request, res: Response, next: NextFunction) {
  if (!checkAuth(req) || !req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  // Google users are always considered verified
  if (req.user.googleId) {
    return next();
  }
  if (req.user.emailVerified) {
    return next();
  }
  res.status(403).json({ message: 'Email verification required' });
}
