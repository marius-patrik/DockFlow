import type { FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';
import type { NestedEntry } from '@dockflow/plugin-preferences/functions/nest-file-entries';
import { useEffect, useState } from 'react';
import { ChunkedRows } from '@/components/ChunkedRows';
import type { NestedEntry } from '@dockflow/plugin-preferences/functions/nest-file-entries';
import { type FileEntry } from '@dockflow/plugin-explorer/components/FileTreeShared';
import { nestedContainsPath } from './nested-contains-path';

/**
 * explorer.fileNesting: a parent file row with collapsible nested
 * children. Clicking the row opens the file and toggles the children;
 * auto-reveal expands a parent hiding the active file.
 */
export function NestedFileNode({
  nested,
  depth,
  renderEntry,
  autoRevealPath,
  defaultOpen,
  initialOpen = false,
  children,
}: {
  nested: NestedEntry<FileEntry>[];
  depth: number;
  renderEntry: (
    entry: FileEntry,
    depth: number,
    nested?: NestedEntry<FileEntry>[],
  ) => React.ReactNode;
  autoRevealPath: string | null;
  defaultOpen?: boolean;
  initialOpen?: boolean;
  children: (open: boolean, toggle: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen || (defaultOpen ?? false));
  useEffect(() => {
    if (autoRevealPath && nestedContainsPath(nested, autoRevealPath)) setOpen(true);
  }, [autoRevealPath, nested]);
  return (
    <div className="min-w-0">
      {children(open, () => setOpen((value) => !value))}
      {open ? (
        <ChunkedRows rows={nested.map((node) => renderEntry(node.entry, depth + 1, node.nested))} />
      ) : null}
    </div>
  );
}
