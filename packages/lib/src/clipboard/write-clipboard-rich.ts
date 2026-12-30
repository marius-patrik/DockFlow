import type { ClipboardPayload, WriteOptions } from './clipboard-types';
import { deniedToast } from './denied-toast';
import { recordClipboard } from './record-clipboard';
import { writeClipboardText } from './write-clipboard-text';

export async function writeClipboardRich(
  payload: ClipboardPayload,
  options: WriteOptions = {},
): Promise<boolean> {
  const text = payload.text ?? '';
  let ok = false;
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      const parts: Record<string, Blob> = {};
      if (text) parts['text/plain'] = new Blob([text], { type: 'text/plain' });
      if (payload.html) parts['text/html'] = new Blob([payload.html], { type: 'text/html' });
      if (payload.imageBlob) parts[payload.imageBlob.type || 'image/png'] = payload.imageBlob;
      await navigator.clipboard.write([new ClipboardItem(parts)]);
      ok = true;
    } catch {
      // Rich write may be denied; text fallback and denied toast follow below.
      ok = false;
    }
  }
  if (!ok && text) ok = await writeClipboardText(text, { ...options, history: false });
  if (ok && options.history !== false) recordClipboard(payload, options.source);
  if (!ok && !options.quiet) deniedToast('copy');
  return ok;
}
