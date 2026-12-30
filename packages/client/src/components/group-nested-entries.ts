import type { FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';
import {
  type NestedEntry,
  nestFileEntries,
} from '@dockflow/plugin-preferences/functions/nest-file-entries';
import type { FileNestingPattern } from '@dockflow/plugin-preferences/functions/parse-file-nesting-patterns';
import { type FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';

/** Group sorted siblings under nesting parents when file nesting is on. */
export function groupNestedEntries(
  entries: FileEntry[],
  nestingPatterns: readonly FileNestingPattern[] | null,
): NestedEntry<FileEntry>[] {
  return nestingPatterns
    ? nestFileEntries(entries, nestingPatterns)
    : entries.map((entry) => ({ entry, nested: [] }));
}
