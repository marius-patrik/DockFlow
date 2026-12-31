import { insertInto } from '@dockflow/lib/declarative-layout/edit-layout-document-insert-into';
import { locate } from '@dockflow/lib/declarative-layout/edit-layout-document-locate';
import { locateInDocument } from '@dockflow/lib/declarative-layout/edit-layout-document-locate-in-document';
import { rebuild } from '@dockflow/lib/declarative-layout/edit-layout-document-rebuild';
import { withRoot } from '@dockflow/lib/declarative-layout/edit-layout-document-with-root';
import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

function containsId(node: LayoutNode, path: string, id: string): boolean {
  return locate(node, path, null, -1, id) !== null;
}

/** Move a node into another container at `index` (default: end). */
export function moveLayoutNode(
  document: LayoutDocument,
  nodeId: string,
  containerId: string,
  index?: number,
): LayoutDocument {
  const source = locateInDocument(document, nodeId);
  if (source.parent === null) throw new Error('layout edit: the root cannot move');
  if (containsId(source.node, source.path, containerId)) {
    throw new Error('layout edit: a node cannot move into its own subtree');
  }
  const removed = rebuild(document.root, '$.root', source.path, () => null);
  if (!removed) throw new Error('layout edit: root removed');
  return insertInto(withRoot(document, removed), containerId, source.node, index);
}
