import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import type { ClipboardHistoryItem } from './clipboard-types';
import { dataUrlToBlob } from './data-url-to-blob';
import { writeClipboardImage } from './write-clipboard-image';
import { writeClipboardRich } from './write-clipboard-rich';
import { writeClipboardText } from './write-clipboard-text';

/** Re-copy a history item to the system clipboard (bumps it in history). */
export async function copyHistoryItem(item: ClipboardHistoryItem): Promise<boolean> {
  if (item.kind === 'image' && item.imageDataUrl) {
    const blob = await dataUrlToBlob(item.imageDataUrl).catch((error: unknown) => {
      reportCaughtError('decode clipboard history image', error);
      return null;
    });
    if (blob) return writeClipboardImage(blob, { source: 'Clipboard history' });
    return false;
  }
  if (item.kind === 'html' && item.html) {
    return writeClipboardRich(
      { text: item.text ?? '', html: item.html },
      { source: 'Clipboard history' },
    );
  }
  return writeClipboardText(item.text ?? '', { source: 'Clipboard history' });
}
