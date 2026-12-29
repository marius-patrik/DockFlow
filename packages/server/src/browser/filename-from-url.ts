import { safeDownloadFilename } from './safe-download-filename';

export function filenameFromUrl(url: string, contentDisposition?: string | null): string {
  if (contentDisposition) {
    const star = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
    const plain = /filename="?([^";]+)"?/i.exec(contentDisposition);
    const candidate = star?.[1] ?? plain?.[1];
    if (candidate) {
      try {
        return safeDownloadFilename(decodeURIComponent(candidate));
      } catch {
        return safeDownloadFilename(candidate);
      }
    }
  }
  try {
    const pathname = new URL(url).pathname;
    const last = pathname.split('/').filter(Boolean).pop();
    if (last) return safeDownloadFilename(decodeURIComponent(last));
  } catch {
    // fall through
  }
  return 'download';
}
