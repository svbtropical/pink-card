export type TextShareOutcome = 'shared' | 'copied' | 'cancelled' | 'unavailable';

type ShareCapableNavigator = Pick<Navigator, 'share'>;
type ClipboardWriter = { writeText: (text: string) => Promise<void> };

export function chooseTextShareStrategy(nav: ShareCapableNavigator): 'share' | 'clipboard' {
  return typeof nav.share === 'function' ? 'share' : 'clipboard';
}

/**
 * Hand a message to the OS share sheet so the user can pick a chat, falling
 * back to the clipboard on desktop browsers that have no sheet.
 *
 * Unlike shareResult this shares text and no file, which is what keeps the
 * message intact in WhatsApp.
 */
export async function shareText(
  message: string,
  nav: ShareCapableNavigator = navigator,
  clipboard: ClipboardWriter | undefined = navigator?.clipboard
): Promise<TextShareOutcome> {
  if (chooseTextShareStrategy(nav) === 'share') {
    try {
      await nav.share({ text: message });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // any other share failure → fall through to the clipboard
    }
  }

  try {
    if (!clipboard) return 'unavailable';
    await clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'unavailable';
  }
}
