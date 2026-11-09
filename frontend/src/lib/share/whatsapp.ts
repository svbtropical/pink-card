/**
 * A link that opens WhatsApp with the message already typed: WhatsApp Web or
 * the desktop app on a laptop, the app itself on a phone, both landing on the
 * chat picker.
 *
 * Deliberately api.whatsapp.com and NOT the shorter wa.me. The wa.me redirect
 * replaces every emoji in the text with U+FFFD on its way through -- verified
 * directly:
 *
 *   in:   %E2%9A%BD prueba %F0%9F%94%B4 fin %E2%80%A2 bullet
 *   out:  %EF%BF%BD prueba %EF%BF%BD fin %E2%80%A2 bullet
 *
 * Note the bullet survives while the ball and the circle do not, so this is
 * something in their shortlink service eating emoji specifically, not an
 * encoding fault. api.whatsapp.com answers 200 with no redirect, so the bytes
 * reach WhatsApp untouched.
 */
export function whatsappShareUrl(message: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}
