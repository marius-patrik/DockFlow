import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { DiscEntry } from '@dockflow/client/lib/video-disc';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { MAX_ENTRIES } from './disc-source-types';

export async function walkFolder(abs: string, prefix = ''): Promise<DiscEntry[]> {
  const out: DiscEntry[] = [];
  const items = await readdir(abs, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'walk folder in video disc',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const item of items) {
    if (out.length >= MAX_ENTRIES) break;
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) out.push(...(await walkFolder(path.join(abs, item.name), rel)));
    else if (item.isFile()) {
      const info = await stat(path.join(abs, item.name)).catch((error: unknown) => {
        ignoreCaughtError(
          'items in video disc',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      out.push({ path: rel, sizeBytes: info?.size ?? 0 });
    }
  }
  return out;
}
