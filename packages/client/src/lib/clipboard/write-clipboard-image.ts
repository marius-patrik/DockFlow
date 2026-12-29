import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { blobToDataUrl } from './blob-to-data-url';
import type { WriteOptions } from './clipboard-types';
import { writeClipboardRich } from './write-clipboard-rich';

export async function writeClipboardImage(
  blob: Blob,
  options: WriteOptions = {},
): Promise<boolean> {
  const imageDataUrl = await blobToDataUrl(blob).catch((error: unknown) => {
    reportCaughtError('encode clipboard image for history', error);
    return undefined;
  });
  return writeClipboardRich({ imageBlob: blob, imageDataUrl }, options);
}
