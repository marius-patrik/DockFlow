import type { ManifestEntry } from './music-library-sources';
import { clampNumber } from './music-library-sources-clamp-number';

export function normalizeManifest(entries: readonly ManifestEntry[]): Map<string, ManifestEntry> {
  const map = new Map<string, ManifestEntry>();
  for (const entry of entries.slice(0, 200_000)) {
    const path = String(entry?.path ?? '')
      .replace(/\\/g, '/')
      .replace(/^\.\//, '');
    if (!path || path.split('/').includes('..')) continue;
    map.set(path, {
      path,
      sizeBytes: clampNumber(entry.sizeBytes, 0, Number.MAX_SAFE_INTEGER, 0),
      modifiedMs: clampNumber(entry.modifiedMs, 0, Number.MAX_SAFE_INTEGER, 0),
      ...(entry.hash ? { hash: String(entry.hash).slice(0, 128) } : {}),
    });
  }
  return map;
}
