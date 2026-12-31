import type { ManifestEntry } from './music-library-sources';
import { normalizeManifest } from './music-library-sources-normalize-manifest';

export function planIncrementalScan(
  previous: readonly ManifestEntry[],
  current: readonly ManifestEntry[],
  mode: 'incremental' | 'full' = 'incremental',
  cap = 500,
): {
  mode: 'incremental' | 'full';
  added: string[];
  changed: string[];
  removed: string[];
  unchanged: number;
  work: string[];
  workTotal: number;
  truncated: boolean;
} {
  const before = normalizeManifest(previous);
  const after = normalizeManifest(current);
  const added: string[] = [];
  const changed: string[] = [];
  const removed: string[] = [];
  let unchanged = 0;
  for (const [path, entry] of after) {
    const old = before.get(path);
    if (!old) added.push(path);
    else if (
      old.sizeBytes !== entry.sizeBytes ||
      old.modifiedMs !== entry.modifiedMs ||
      (old.hash && entry.hash && old.hash !== entry.hash)
    ) {
      changed.push(path);
    } else unchanged += 1;
  }
  for (const path of before.keys()) if (!after.has(path)) removed.push(path);
  added.sort();
  changed.sort();
  removed.sort();
  const allWork = mode === 'full' ? [...after.keys()].sort() : [...added, ...changed].sort();
  const limit = Math.max(1, Math.min(10_000, Math.floor(cap) || 500));
  return {
    mode,
    added,
    changed,
    removed,
    unchanged,
    work: allWork.slice(0, limit),
    workTotal: allWork.length,
    truncated: allWork.length > limit,
  };
}
