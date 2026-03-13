import { Resend } from 'resend';

const resendApiKey = process.env.RESEND_API_KEY || '';
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const fromEmail = process.env.FROM_EMAIL || 'onboarding@resend.dev';

let resend: Resend | null = null;

function getResendClient(): Resend | null {
  if (!resendApiKey) return null;
  if (!resend) {
    resend = new Resend(resendApiKey);
  }
  return resend;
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
