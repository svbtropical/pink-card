import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as LocalStrategy } from 'passport-local';
import argon2 from 'argon2';
import { normalizeEmail, emailMatches } from '../lib/email.js';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq, count } from 'drizzle-orm';
import type { PassportStatic } from 'passport';
import { gravatarUrl } from '../utils/gravatar.js';

export function configurePassport(passport: PassportStatic): void {
  // Serialize user ID into session
  passport.serializeUser((user: Express.User, done) => {
    done(null, user.id);
  });

  // Deserialize user from session by ID
  passport.deserializeUser(async (id: number, done) => {
    try {
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, id));
      done(null, user || null);
    } catch (err) {
      done(err);
    }
  });

  // Google OAuth2 Strategy
  const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/auth/google/callback';

  // Only register Google strategy if credentials are configured
  if (googleClientId && googleClientSecret) {
    passport.use(new GoogleStrategy(
      {
        clientID: googleClientId,
        clientSecret: googleClientSecret,
        callbackURL: googleCallbackUrl,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const googleId = profile.id;
          const email = profile.emails?.[0]?.value;
          const displayName = profile.displayName || 'Google User';
          // Gravatar first; Google photo as the fallback when no Gravatar exists.
          const googlePhoto = profile.photos?.[0]?.value || undefined;

          // Look up by googleId first
          let [existingUser] = await db
            .select()
            .from(users)
            .where(eq(users.googleId, googleId));

          if (existingUser) {
            return done(null, existingUser);
          }

          // Look up by email to link accounts. Case-insensitive on purpose: an
          // exact-match miss here silently creates a SECOND account for someone
          // who registered the same address with different capitalisation.
          if (email) {
            [existingUser] = await db
              .select()
              .from(users)
              .where(emailMatches(email));

            if (existingUser) {
              // Link Google account to existing user
              const [updated] = await db
                .update(users)
                .set({
                  googleId,
                  avatarUrl: gravatarUrl(existingUser.email, googlePhoto),
                  emailVerified: true,
                })
                .where(eq(users.id, existingUser.id))
                .returning();
              return done(null, updated);
            }
          }

          // Check if this is the first user (auto-admin)
          const [{ userCount }] = await db
            .select({ userCount: count() })
            .from(users);
          const isFirstUser = Number(userCount) === 0;

          // Create new user
          const [newUser] = await db
            .insert(users)
            .values({
              email: normalizeEmail(email || `google-${googleId}@noemail.local`),
              googleId,
              displayName,
              // Gravatar first; Google photo as the fallback.
              avatarUrl: gravatarUrl(email || `google-${googleId}@noemail.local`, googlePhoto),
              emailVerified: true,
              role: isFirstUser ? 'admin' : 'player',
            })
            .returning();

          return done(null, newUser);
        } catch (err) {
          return done(err as Error);
        }
      },
    ));
  }

  // Local Strategy (email/password)
  passport.use(new LocalStrategy(
    { usernameField: 'email', passwordField: 'password' },
    async (email, password, done) => {
      try {
        const [user] = await db
          .select()
          .from(users)
          .where(emailMatches(email));

        if (!user || !user.passwordHash) {
          return done(null, false, { message: 'Invalid email or password' });
        }

        // Check email verification
        if (!user.emailVerified) {
          return done(null, false, { message: 'Please verify your email before logging in' });
        }

        // Verify password
        const isValid = await argon2.verify(user.passwordHash, password);
        if (!isValid) {
          return done(null, false, { message: 'Invalid email or password' });
        }

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    },
  ));
}
