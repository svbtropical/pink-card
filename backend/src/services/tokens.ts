import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { verificationTokens } from '../db/schema.js';
import { and, eq } from 'drizzle-orm';

type TokenType = 'email_verification' | 'password_reset';

const TOKEN_TTL: Record<TokenType, number> = {
  email_verification: 24 * 60 * 60 * 1000, // 24 hours
  password_reset: 1 * 60 * 60 * 1000,      // 1 hour
};

/**
 * Create a verification or password reset token for a user.
 * Returns the raw token string (to be sent via email).
 */
export async function createToken(userId: number, type: TokenType): Promise<string> {
  const token = nanoid(64);
  const expiresAt = new Date(Date.now() + TOKEN_TTL[type]).toISOString();

  await db.insert(verificationTokens).values({
    userId,
    token,
    type,
    expiresAt,
  });

  return token;
}

/**
 * Validate a token: return the row if valid and non-expired, null otherwise.
 */
export async function validateToken(token: string, type: TokenType) {
  const rows = await db
    .select()
    .from(verificationTokens)
    .where(and(
      eq(verificationTokens.token, token),
      eq(verificationTokens.type, type),
    ));

  if (rows.length === 0) return null;

  const row = rows[0];
  if (new Date(row.expiresAt) < new Date()) return null;

  return row;
}

/**
 * Consume a token: validate, then delete it. Returns the row if valid, null otherwise.
 */
export async function consumeToken(token: string, type: TokenType) {
  const row = await validateToken(token, type);
  if (!row) return null;

  await db
    .delete(verificationTokens)
    .where(eq(verificationTokens.id, row.id));

  return row;
}
