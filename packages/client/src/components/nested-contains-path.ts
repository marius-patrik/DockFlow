import type { NestedEntry } from '@/lib/workbench-options/nest-file-entries';
import type { FileEntry } from './FileTreeShared';

export function nestedContainsPath(nested: NestedEntry<FileEntry>[], path: string): boolean {
  return nested.some((node) => node.entry.path === path || nestedContainsPath(node.nested, path));
}
