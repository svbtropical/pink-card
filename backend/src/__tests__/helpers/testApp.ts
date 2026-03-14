import express, { Request, Response, NextFunction } from 'express';
import { app } from '../../app.js';

/**
 * Creates a middleware that injects a fake authenticated user into the request.
 * This bypasses Passport entirely for integration tests.
 */
export function mockAuth(user: Express.User) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.user = user;
    (req as any).isAuthenticated = () => true;
    next();
  };
}

/**
 * Creates a test Express app with game/roster routes mounted,
 * bypassing session and passport middleware.
 * We build a minimal app rather than reusing the main app to avoid
 * needing a real PostgreSQL session store.
 */
export function createTestApp() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(express.urlencoded({ extended: false }));
  return testApp;
}
