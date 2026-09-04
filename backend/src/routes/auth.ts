import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import argon2 from 'argon2';
import { normalizeEmail, emailMatches } from '../lib/email.js';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, games, gamePlayers } from '../db/schema.js';
import { eq, and, count, inArray } from 'drizzle-orm';
import { createToken, consumeToken } from '../services/tokens.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/email.js';
import { isAuthenticated } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { gravatarUrl } from '../utils/gravatar.js';

export const authRouter = Router();

// Validation schemas
const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  displayName: z.string().min(1, 'Display name is required').max(100),
  inviteToken: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const verifyEmailSchema = z.object({
  token: z.string().min(1, 'Token is required'),
});

const requestResetSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

// POST /register
authRouter.post('/register', validate(registerSchema), async (req: Request, res: Response) => {
  try {
    const { password, displayName, inviteToken } = req.body;
    // Stored and compared in canonical form so that a difference in casing
    // cannot produce a second account for the same person.
    const email = normalizeEmail(req.body.email);

    // Check if email already exists (case-insensitively -- rows created before
    // normalization may be stored in any casing)
    const [existingUser] = await db
      .select()
      .from(users)
      .where(emailMatches(email));

    if (existingUser) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    // Hash password
    const passwordHash = await argon2.hash(password);

    // Check if this is the first user (auto-admin)
    const [{ userCount }] = await db
      .select({ userCount: count() })
      .from(users);
    const isFirstUser = Number(userCount) === 0;

    // Create user
    const [newUser] = await db
      .insert(users)
      .values({
        email,
        passwordHash,
        displayName,
        role: isFirstUser ? 'admin' : 'player',
        emailVerified: false,
        // Default avatar = the email's Gravatar (falls back to initials in the
        // UI when the address has no Gravatar set).
        avatarUrl: gravatarUrl(email),
      })
      .returning();

    // If invite token provided, validate and mark it as used
    if (inviteToken) {
      const { inviteTokens } = await import('../db/schema.js');
      const [invite] = await db
        .select()
        .from(inviteTokens)
        .where(eq(inviteTokens.token, inviteToken));

      if (invite && !invite.usedBy && new Date(invite.expiresAt) > new Date()) {
        await db
          .update(inviteTokens)
          .set({ usedBy: newUser.id })
          .where(eq(inviteTokens.id, invite.id));
      }
    }

    // Create email verification token and send email
    const verificationToken = await createToken(newUser.id, 'email_verification');
    await sendVerificationEmail(email, verificationToken);

    res.status(201).json({
      message: 'Check your email to verify your account',
      user: {
        id: newUser.id,
        email: newUser.email,
        displayName: newUser.displayName,
        role: newUser.role,
      },
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ message: 'Registration failed' });
  }
});

// POST /login
authRouter.post('/login', validate(loginSchema), (req: Request, res: Response, next: NextFunction) => {
  passport.authenticate('local', (err: any, user: Express.User | false, info: any) => {
    if (err) return next(err);
    if (!user) {
      const status = info?.message?.includes('verify') ? 403 : 401;
      return res.status(status).json({ message: info?.message || 'Authentication failed' });
    }
    req.logIn(user, (loginErr) => {
      if (loginErr) return next(loginErr);
      return res.json({
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          role: user.role,
          emailVerified: user.emailVerified,
        },
      });
    });
  })(req, res, next);
});

// GET /google -- initiate Google OAuth
authRouter.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

// GET /google/callback
authRouter.get('/google/callback',
  passport.authenticate('google', {
    failureRedirect: '/login?error=google',
  }),
  (req: Request, res: Response) => {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(frontendUrl);
  },
);

// POST /verify-email
authRouter.post('/verify-email', validate(verifyEmailSchema), async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    const tokenRow = await consumeToken(token, 'email_verification');

    if (!tokenRow) {
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, tokenRow.userId));

    res.json({ message: 'Email verified successfully' });
  } catch (err) {
    console.error('Email verification error:', err);
    res.status(500).json({ message: 'Verification failed' });
  }
});

// POST /resend-verification
authRouter.post('/resend-verification', validate(requestResetSchema), async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body.email);

    const [user] = await db
      .select()
      .from(users)
      .where(emailMatches(email));

    if (user && !user.emailVerified) {
      const token = await createToken(user.id, 'email_verification');
      await sendVerificationEmail(email, token);
    }

    // Always return 200 to not leak whether email exists
    res.json({ message: 'If that email exists and is unverified, a new link has been sent' });
  } catch (err) {
    console.error('Resend verification error:', err);
    res.status(500).json({ message: 'Request failed' });
  }
});

// POST /request-reset
authRouter.post('/request-reset', validate(requestResetSchema), async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body.email);

    // Always return 200 to not leak whether email exists
    const [user] = await db
      .select()
      .from(users)
      .where(emailMatches(email));

    if (user) {
      const resetToken = await createToken(user.id, 'password_reset');
      await sendPasswordResetEmail(email, resetToken);
    }

    res.json({ message: 'If that email exists, a reset link has been sent' });
  } catch (err) {
    console.error('Password reset request error:', err);
    res.status(500).json({ message: 'Request failed' });
  }
});

// POST /reset-password
authRouter.post('/reset-password', validate(resetPasswordSchema), async (req: Request, res: Response) => {
  try {
    const { token, password } = req.body;
    const tokenRow = await consumeToken(token, 'password_reset');

    if (!tokenRow) {
      return res.status(400).json({ message: 'Invalid or expired reset token' });
    }

    const passwordHash = await argon2.hash(password);
    await db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, tokenRow.userId));

    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    console.error('Password reset error:', err);
    res.status(500).json({ message: 'Password reset failed' });
  }
});

// GET /me
authRouter.get('/me', isAuthenticated, (req: Request, res: Response) => {
  const user = req.user!;
  res.json({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    emailVerified: user.emailVerified,
  });
});

// DELETE /account -- anonymize (not delete) the user's row; historical
// games/rankings/MVP votes reference the user, so we scrub PII instead of
// removing it. Only upcoming games are affected -- past participation stays.
authRouter.delete('/account', isAuthenticated, async (req: Request, res: Response) => {
  try {
    const user = req.user!;

    // Remove the user from any upcoming games (leave past participation intact)
    const upcomingGames = await db
      .select({ id: games.id })
      .from(games)
      .where(eq(games.status, 'upcoming'));

    if (upcomingGames.length > 0) {
      await db
        .delete(gamePlayers)
        .where(
          and(
            eq(gamePlayers.userId, user.id),
            inArray(gamePlayers.gameId, upcomingGames.map((g) => g.id))
          )
        );
    }

    // Anonymize the user row
    await db
      .update(users)
      .set({
        displayName: 'Jugador eliminado',
        email: `deleted-${user.id}@removed.local`,
        passwordHash: null,
        googleId: null,
        avatarUrl: null,
        emailVerified: false,
        emailNotifications: false,
      })
      .where(eq(users.id, user.id));

    // Destroy the session
    req.logout((err) => {
      if (err) {
        return res.status(500).json({ message: 'Account deletion failed' });
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          return res.status(500).json({ message: 'Session cleanup failed' });
        }
        res.clearCookie('connect.sid');
        res.json({ message: 'Cuenta eliminada' });
      });
    });
  } catch (err) {
    console.error('Account deletion error:', err);
    res.status(500).json({ message: 'Account deletion failed' });
  }
});

// POST /logout
authRouter.post('/logout', (req: Request, res: Response) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ message: 'Logout failed' });
    }
    req.session.destroy((destroyErr) => {
      if (destroyErr) {
        return res.status(500).json({ message: 'Session cleanup failed' });
      }
      res.clearCookie('connect.sid');
      res.json({ message: 'Logged out' });
    });
  });
});
