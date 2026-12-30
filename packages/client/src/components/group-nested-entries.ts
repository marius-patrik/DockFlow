import { type NestedEntry, nestFileEntries } from '@/lib/workbench-options/nest-file-entries';
import type { FileNestingPattern } from '@/lib/workbench-options/parse-file-nesting-patterns';
import type { FileEntry } from './FileTreeShared';

/** Group sorted siblings under nesting parents when file nesting is on. */
export function groupNestedEntries(
  entries: FileEntry[],
  nestingPatterns: readonly FileNestingPattern[] | null,
): NestedEntry<FileEntry>[] {
  return nestingPatterns
    ? nestFileEntries(entries, nestingPatterns)
    : entries.map((entry) => ({ entry, nested: [] }));
}
