import nodemailer, { type Transporter } from 'nodemailer';
import { createHmac } from 'crypto';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const gmailUser = process.env.GMAIL_USER || '';
const gmailAppPassword = process.env.GMAIL_APP_PASSWORD || '';
export const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
// Gmail forces From to match the authenticated user, so we derive it rather
// than letting FROM_EMAIL be a separate knob.
export const fromEmail = gmailUser ? `"Pink Card" <${gmailUser}>` : '';

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!gmailUser || !gmailAppPassword) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: gmailUser, pass: gmailAppPassword },
    });
  }
  return transporter;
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
    <div style="background:#fdf2f8;padding:16px;border-radius:8px;margin:16px 0;">
      <p style="margin:4px 0;"><strong>Fecha:</strong> ${formatGameDate(game.date)}</p>
      <p style="margin:4px 0;"><strong>Lugar:</strong> ${game.location}</p>
      <p style="margin:4px 0;"><strong>Formato:</strong> ${game.format} ${categoryLabel(game.category)}</p>
    </div>
  `;
}

function ctaButton(gameId: number): string {
  return `
    <p style="text-align:center;margin:24px 0;">
      <a href="${frontendUrl}/games/${gameId}" style="background:#db2777;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;">Ver partido</a>
    </p>
  `;
}

function unsubscribeFooter(unsubscribeToken: string): string {
  return `
    <hr style="margin:32px 0;border:none;border-top:1px solid #ddd;" />
    <p style="font-size:12px;color:#888;text-align:center;">
      No quieres recibir más emails? <a href="${frontendUrl}/api/settings/unsubscribe?token=${unsubscribeToken}" style="color:#888;">Darse de baja</a>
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
    <p>Se ha creado un nuevo ${categoryLabel(game.category)}. Apúntate!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildThresholdReachedHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Ya somos suficientes para jugar</h2>
    <p>Se ha alcanzado el mínimo de jugadores. El ${categoryLabel(game.category)} va para adelante!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildThresholdDroppedHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Ya no somos suficientes</h2>
    <p>Alguien se ha dado de baja y ahora necesitamos más jugadores. Anima a alguien!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildWaitlistPromotionHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Tienes plaza!</h2>
    <p>Se ha liberado un hueco y has pasado de la lista de espera a confirmado. Nos vemos allí!</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

export function buildRemovedFromGameHtml(game: GameForEmail, unsubscribeToken: string): string {
  return emailWrapper(`
    <h2>Te han quitado del ${categoryLabel(game.category)}</h2>
    <p>Un administrador te ha quitado de la lista. Si ha sido un error, puedes volver a apuntarte desde la app.</p>
    ${gameDetailsBlock(game)}
    ${ctaButton(game.id)}
    ${unsubscribeFooter(unsubscribeToken)}
  `);
}

// --- Single send helper ---

// Used by notifications.ts for one-off sends (e.g. waitlist promotion)
// where the batch helper would be overkill. Returns true if sent, false if
// credentials are missing (dev mode).
export async function sendSingleEmail(opts: {
  to: string;
  subject: string;
  html: string;
  devLogLabel?: string;
}): Promise<boolean> {
  const t = getTransporter();
  if (!t) {
    console.log(`[DEV] Would send email to ${opts.to}: "${opts.devLogLabel ?? opts.subject}"`);
    return false;
  }
  await t.sendMail({ from: fromEmail, to: opts.to, subject: opts.subject, html: opts.html });
  return true;
}

// --- Batch send helper ---

// Gmail SMTP has no "batch" API. We send one message per recipient so each
// person gets their own unsubscribe token. Sent sequentially to stay well
// under Gmail's concurrent-connection and daily-send limits.
export async function sendBatchNotification(
  recipients: { id: number; email: string }[],
  subject: string,
  htmlBuilder: (token: string) => string
): Promise<void> {
  if (recipients.length === 0) return;

  const t = getTransporter();
  if (!t) {
    console.log(`[DEV] Would send ${recipients.length} notification emails: "${subject}"`);
    return;
  }

  for (const r of recipients) {
    try {
      await t.sendMail({
        from: fromEmail,
        to: r.email,
        subject,
        html: htmlBuilder(generateUnsubscribeToken(r.id)),
      });
    } catch (err) {
      console.error(`[email] failed to send "${subject}" to ${r.email}:`, err);
    }
  }
}

/**
 * Send email verification link to user.
 * Falls back to console logging in dev mode (no Gmail creds).
 */
export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const verifyUrl = `${frontendUrl}/verify-email?token=${token}`;
  const t = getTransporter();

  if (!t) {
    console.log(`[DEV] Verification email for ${email}: ${verifyUrl}`);
    console.log(`[DEV] Token: ${token}`);
    return;
  }

  await t.sendMail({
    from: fromEmail,
    to: email,
    subject: 'Verify your email - Pink Card',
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
 * Falls back to console logging in dev mode (no Gmail creds).
 */
export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
  const t = getTransporter();

  if (!t) {
    console.log(`[DEV] Password reset email for ${email}: ${resetUrl}`);
    console.log(`[DEV] Token: ${token}`);
    return;
  }

  await t.sendMail({
    from: fromEmail,
    to: email,
    subject: 'Reset your password - Pink Card',
    html: `
      <h1>Reset your password</h1>
      <p>Click the link below to reset your password:</p>
      <p><a href="${resetUrl}">Reset Password</a></p>
      <p>This link expires in 1 hour.</p>
      <p>If you didn't request a password reset, you can safely ignore this email.</p>
    `,
  });
}
