import { Resend } from 'resend';
import { createHmac } from 'crypto';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const resendApiKey = process.env.RESEND_API_KEY || '';
export const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
export const fromEmail = process.env.FROM_EMAIL || 'onboarding@resend.dev';

let resend: Resend | null = null;

export function getResendClient(): Resend | null {
  if (!resendApiKey) return null;
  if (!resend) {
    resend = new Resend(resendApiKey);
  }
  return resend;
}

// --- Unsubscribe Token (HMAC-signed) ---

function getHmacSecret(): string {
  return process.env.SESSION_SECRET || 'dev-secret';
}

export function generateUnsubscribeToken(userId: number): string {
  const payload = `unsub:${userId}`;
  const signature = createHmac('sha256', getHmacSecret()).update(payload).digest('hex');
  return `${userId}:${signature}`;
}

export function verifyUnsubscribeToken(token: string): number | null {
  const parts = token.split(':');
  if (parts.length !== 2) return null;
  const [userIdStr, signature] = parts;
  const userId = parseInt(userIdStr, 10);
  if (isNaN(userId)) return null;
  const expected = createHmac('sha256', getHmacSecret()).update(`unsub:${userId}`).digest('hex');
  if (signature !== expected) return null;
  return userId;
}

// --- Game type for email builders ---

interface GameForEmail {
  id: number;
  date: string;
  location: string;
  format: string;
  category: string;
}

function categoryLabel(category: string): string {
  return category === 'training' ? 'entrenamiento' : 'partido';
}

function formatGameDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return format(d, "EEEE d 'de' MMMM, HH:mm", { locale: es });
  } catch {
    return dateStr;
  }
}

function gameDetailsBlock(game: GameForEmail): string {
  return `
    <div style="background:#e8f5e9;padding:16px;border-radius:8px;margin:16px 0;">
      <p style="margin:4px 0;"><strong>Fecha:</strong> ${formatGameDate(game.date)}</p>
      <p style="margin:4px 0;"><strong>Lugar:</strong> ${game.location}</p>
      <p style="margin:4px 0;"><strong>Formato:</strong> ${game.format} ${categoryLabel(game.category)}</p>
    </div>
  `;
}

function ctaButton(gameId: number): string {
  return `
    <p style="text-align:center;margin:24px 0;">
      <a href="${frontendUrl}/games/${gameId}" style="background:#2e7d32;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;">Ver partido</a>
    </p>
  `;
}

function unsubscribeFooter(unsubscribeToken: string): string {
  return `
    <hr style="margin:32px 0;border:none;border-top:1px solid #ddd;" />
    <p style="font-size:12px;color:#888;text-align:center;">
      No quieres recibir mas emails? <a href="${frontendUrl}/api/settings/unsubscribe?token=${unsubscribeToken}" style="color:#888;">Darse de baja</a>
    </p>
  `;
}

function emailWrapper(content: string): string {
  return `<div style="max-width:480px;margin:0 auto;font-family:sans-serif;color:#333;">${content}</div>`;
}

// --- HTML email builders ---

export function buildNewGameHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Nuevo ${categoryLabel(game.category)} creado</h2>
    <p>Se ha creado un nuevo ${categoryLabel(game.category)}. Apuntate!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildThresholdReachedHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Ya somos suficientes para jugar</h2>
    <p>Se ha alcanzado el minimo de jugadores. El ${categoryLabel(game.category)} va para adelante!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildThresholdDroppedHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Ya no somos suficientes</h2>
    <p>Alguien se ha dado de baja y ahora necesitamos mas jugadores. Anima a alguien!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildWaitlistPromotionHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Tienes plaza!</h2>
    <p>Se ha liberado un hueco y has pasado de la lista de espera a confirmado. Nos vemos alli!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

// --- Batch send helper ---

export async function sendBatchNotification(
  recipients: { id: number; email: string }[],
  subject: string,
  htmlBuilder: (token: string) => string
): Promise<void> {
  if (recipients.length === 0) return;

  const client = getResendClient();

  if (!client) {
    console.log(`[DEV] Would send ${recipients.length} notification emails: "${subject}"`);
    return;
  }

  // Resend batch supports up to 100 emails per call
  const batchSize = 100;
  for (let i = 0; i < recipients.length; i += batchSize) {
    const batch = recipients.slice(i, i + batchSize);
    const emails = batch.map((r) => ({
      from: fromEmail,
      to: r.email,
      subject,
      html: htmlBuilder(generateUnsubscribeToken(r.id)),
    }));

    await (client as any).batch.send(emails);
  }
}

/**
 * Send email verification link to user.
 * Falls back to console logging in dev mode (no RESEND_API_KEY).
 */
export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const verifyUrl = `${frontendUrl}/verify-email?token=${token}`;
  const client = getResendClient();

  if (!client) {
    console.log(`[DEV] Verification email for ${email}: ${verifyUrl}`);
    console.log(`[DEV] Token: ${token}`);
    return;
  }

  await client.emails.send({
    from: fromEmail,
    to: email,
    subject: 'Verify your email - Partio a do Gole',
    html: `
      <h1>Verify your email</h1>
      <p>Click the link below to verify your email address:</p>
      <p><a href="${verifyUrl}">Verify Email</a></p>
      <p>This link expires in 24 hours.</p>
      <p>If you didn't create an account, you can safely ignore this email.</p>
    `,
  });
}

/**
 * Send password reset link to user.
 * Falls back to console logging in dev mode (no RESEND_API_KEY).
 */
export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
  const client = getResendClient();

  if (!client) {
    console.log(`[DEV] Password reset email for ${email}: ${resetUrl}`);
    console.log(`[DEV] Token: ${token}`);
    return;
  }

  await client.emails.send({
    from: fromEmail,
    to: email,
    subject: 'Reset your password - Partio a do Gole',
    html: `
      <h1>Reset your password</h1>
      <p>Click the link below to reset your password:</p>
      <p><a href="${resetUrl}">Reset Password</a></p>
      <p>This link expires in 1 hour.</p>
      <p>If you didn't request a password reset, you can safely ignore this email.</p>
    `,
  });
}
