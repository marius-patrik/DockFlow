import { locateInDocument } from './edit-layout-document-locate-in-document';
import { rebuild } from './edit-layout-document-rebuild';
import { withRoot } from './edit-layout-document-with-root';
import type { JsonValue, LayoutDocument } from './types';

/** Merge props into an element node (inspector edits). */
export function setLayoutElementProps(
  document: LayoutDocument,
  nodeId: string,
  props: Record<string, JsonValue>,
): LayoutDocument {
  const target = locateInDocument(document, nodeId);
  if (!('element' in target.node)) {
    throw new Error(`layout edit: "${nodeId}" is not an element`);
  }
  const root = rebuild(document.root, '$.root', target.path, (node) =>
    'element' in node ? { ...node, props: { ...node.props, ...props } } : node,
  );
  if (!root) throw new Error('layout edit: root removed');
  return withRoot(document, root);
}
