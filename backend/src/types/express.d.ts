import { users } from '../db/schema.js';

type User = typeof users.$inferSelect;

declare global {
  namespace Express {
    interface User {
      id: number;
      email: string;
      passwordHash: string | null;
      googleId: string | null;
      displayName: string;
      avatarUrl: string | null;
      role: 'player' | 'admin' | 'owner';
      emailVerified: boolean;
      createdAt: string;
    }
  }
}
