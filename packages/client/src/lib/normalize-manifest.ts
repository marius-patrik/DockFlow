import { foldLibraryText } from './fold-library-text';
import type { ClientManifestEntry } from './music-residency';
import { numOrNull } from './music-residency-num-or-null';
import { str } from './music-residency-str';

export function normalizeManifest(raw: unknown): ClientManifestEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientManifestEntry[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const relPath = str(record.relPath ?? record.path, 1000).replace(/\\/g, '/');
    const key = foldLibraryText(relPath);
    if (!relPath || seen.has(key)) continue;
    seen.add(key);
    out.push({
      relPath,
      sizeBytes: numOrNull(record.sizeBytes),
      mtimeMs: numOrNull(record.mtimeMs),
      hash: str(record.hash, 256),
    });
  }
  return out;
}
