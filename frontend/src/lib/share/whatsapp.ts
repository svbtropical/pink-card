/**
 * A link that opens WhatsApp with the message already typed: WhatsApp Web or
 * the desktop app on a laptop, the app itself on a phone, both landing on the
 * chat picker.
 *
 * This replaced navigator.share, which looked like the native choice but gave
 * back a promise that never settled on Chrome for Windows -- the share sheet
 * never appeared and the button simply sat there disabled. A plain link has
 * nothing to hang on.
 */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
