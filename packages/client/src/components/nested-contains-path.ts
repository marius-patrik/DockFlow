import type { FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';
import type { NestedEntry } from '@dockflow/plugin-preferences/functions/nest-file-entries';
import { type FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';

export function nestedContainsPath(nested: NestedEntry<FileEntry>[], path: string): boolean {
  return nested.some((node) => node.entry.path === path || nestedContainsPath(node.nested, path));
}
