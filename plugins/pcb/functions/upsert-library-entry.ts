import type { LibraryTableEntry } from './library-manager';

export function upsertLibraryEntry(
  entries: LibraryTableEntry[],
  entry: LibraryTableEntry,
): LibraryTableEntry[] {
  const rest = entries.filter(
    (existing) =>
      !(
        existing.kind === entry.kind &&
        existing.scope === entry.scope &&
        existing.nickname === entry.nickname
      ),
  );
  return [...rest, entry];
}
