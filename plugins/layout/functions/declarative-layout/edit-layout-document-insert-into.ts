import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';
import { locateInDocument } from './edit-layout-document-locate-in-document';
import { rebuild } from './edit-layout-document-rebuild';
import { withRoot } from './edit-layout-document-with-root';

export function insertInto(
  document: LayoutDocument,
  containerId: string,
  child: LayoutNode,
  index?: number,
): LayoutDocument {
  const target = locateInDocument(document, containerId);
  if (!('children' in target.node)) {
    throw new Error(`layout edit: "${containerId}" is not a container`);
  }
  const root = rebuild(document.root, '$.root', target.path, (node) => {
    if (!('children' in node)) return node;
    const children = [...node.children];
    const at =
      index === undefined ? children.length : Math.max(0, Math.min(index, children.length));
    children.splice(at, 0, child);
    return { ...node, children };
  });
  if (!root) throw new Error('layout edit: root removed');
  return withRoot(document, root);
}
