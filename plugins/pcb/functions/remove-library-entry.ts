import type { LibraryKind, LibraryScope, LibraryTableEntry } from './library-manager';

export function removeLibraryEntry(
  entries: LibraryTableEntry[],
  kind: LibraryKind,
  scope: LibraryScope,
  nickname: string,
): LibraryTableEntry[] {
  return entries.filter(
    (entry) => !(entry.kind === kind && entry.scope === scope && entry.nickname === nickname),
  );
}
