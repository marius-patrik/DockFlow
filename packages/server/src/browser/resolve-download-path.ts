import path from 'node:path';
import { BROWSER_DOWNLOADS_DIR } from './downloads-dir';
import { safeDownloadFilename } from './safe-download-filename';

/** Resolve a path inside downloads/, refusing anything that escapes it. */
export function resolveDownloadPath(filename: string): string {
  const resolved = path.resolve(BROWSER_DOWNLOADS_DIR, safeDownloadFilename(filename));
  if (!resolved.startsWith(`${BROWSER_DOWNLOADS_DIR}${path.sep}`)) {
    throw new Error('Download path escapes downloads/');
  }
  return resolved;
}
