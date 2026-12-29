import { stat } from 'node:fs/promises';
import path from 'node:path';
import { resolveDownloadPath } from './resolve-download-path';
import { safeDownloadFilename } from './safe-download-filename';

export async function uniqueDownloadPath(filename: string): Promise<string> {
  const safe = safeDownloadFilename(filename);
  const ext = path.extname(safe);
  const stem = ext ? safe.slice(0, -ext.length) : safe;
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const candidate = resolveDownloadPath(attempt === 0 ? safe : `${stem} (${attempt})${ext}`);
    try {
      await stat(candidate);
    } catch {
      return candidate;
    }
  }
  return resolveDownloadPath(`${stem}-${Date.now()}${ext}`);
}
