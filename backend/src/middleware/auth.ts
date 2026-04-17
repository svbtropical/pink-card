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

export function isAdmin(req: Request, res: Response, next: NextFunction) {
  if (checkAuth(req) && req.user?.role === 'admin') {
    return next();
  }
  res.status(403).json({ message: 'Admin access required' });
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
