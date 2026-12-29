import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { blobToDataUrl } from './blob-to-data-url';
import type { ClipboardPayload } from './clipboard-types';
import { readClipboardText } from './read-clipboard-text';

export async function readClipboardPayload(
  options: { quiet?: boolean } = {},
): Promise<ClipboardPayload | null> {
  if (navigator.clipboard?.read) {
    try {
      const entries = await navigator.clipboard.read();
      const payload: ClipboardPayload = {};
      for (const entry of entries) {
        for (const type of entry.types) {
          if (type === 'text/plain') {
            payload.text = await (await entry.getType(type)).text();
          } else if (type === 'text/html') {
            payload.html = await (await entry.getType(type)).text();
          } else if (type.startsWith('image/')) {
            payload.imageBlob = await entry.getType(type);
            payload.imageDataUrl = await blobToDataUrl(payload.imageBlob).catch(
              (error: unknown) => {
                reportCaughtError('decode clipboard image', error);
                return undefined;
              },
            );
          }
        }
      }
      return payload;
    } catch {
      // Fall through to text-only read.
    }
  }
  const text = await readClipboardText(options);
  return text === null ? null : { text };
}
