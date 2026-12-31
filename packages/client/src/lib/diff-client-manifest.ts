import { foldLibraryText } from './fold-library-text';
import type { ClientManifestEntry, ManifestDiff } from './music-residency';

/** Client-scan contract: what a device folder scan must report. */
export function diffClientManifest(
  previous: ClientManifestEntry[],
  current: ClientManifestEntry[],
): ManifestDiff {
  const before = new Map(previous.map((entry) => [foldLibraryText(entry.relPath), entry]));
  const after = new Map(current.map((entry) => [foldLibraryText(entry.relPath), entry]));
  const diff: ManifestDiff = { added: [], removed: [], changed: [], unchanged: 0 };
  for (const [key, entry] of after) {
    const old = before.get(key);
    if (!old) diff.added.push(entry);
    else if (
      (entry.hash && old.hash && entry.hash !== old.hash) ||
      entry.sizeBytes !== old.sizeBytes ||
      entry.mtimeMs !== old.mtimeMs
    )
      diff.changed.push({ before: old, after: entry });
    else diff.unchanged += 1;
  }
  for (const [key, entry] of before) if (!after.has(key)) diff.removed.push(entry);
  return diff;
}
