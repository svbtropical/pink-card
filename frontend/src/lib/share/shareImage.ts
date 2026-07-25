export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

export function chooseShareStrategy(
  file: File,
  nav: Pick<Navigator, 'share' | 'canShare'>,
): 'share' | 'download' {
  const hasShare = typeof nav.share === 'function';
  const canShareFiles = typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
  return hasShare && canShareFiles ? 'share' : 'download';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function shareResult(opts: {
  blob: Blob;
  filename: string;
  caption: string;
}): Promise<ShareOutcome> {
  const file = new File([opts.blob], opts.filename, { type: 'image/png' });

  if (chooseShareStrategy(file, navigator) === 'share') {
    try {
      await navigator.share({ files: [file], text: opts.caption });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // any other share error → fall through to download
    }
  }

  downloadBlob(opts.blob, opts.filename);
  try {
    await navigator.clipboard?.writeText(opts.caption);
  } catch {
    // clipboard is best-effort
  }
  return 'downloaded';
}
