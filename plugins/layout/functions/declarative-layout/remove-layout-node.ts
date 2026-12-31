import type { LayoutDocument } from '@dockflow/lib/declarative-layout/types';
import { locateInDocument } from './edit-layout-document-locate-in-document';
import { rebuild } from './edit-layout-document-rebuild';

/** Remove a node into `detached`, preserved for restore. */
export function removeLayoutNode(document: LayoutDocument, nodeId: string): LayoutDocument {
  const source = locateInDocument(document, nodeId);
  if (source.parent === null) throw new Error('layout edit: the root cannot be removed');
  const root = rebuild(document.root, '$.root', source.path, () => null);
  if (!root) throw new Error('layout edit: root removed');
  return {
    ...document,
    root,
    detached: [...(document.detached ?? []), source.node],
  };
}
