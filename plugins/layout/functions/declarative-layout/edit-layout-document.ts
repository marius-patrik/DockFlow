import { layoutNodeId } from '@dockflow/lib/declarative-layout/layout-node-id';
import type { JsonValue, LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

/**
 * Edit mode on the declarative tree: pure, immutable operations
 * over a layout document — add an element (shell chrome or
 * `panel:<id>`) into a container, move a node between containers,
 * remove a node into `detached` (lossless, restorable), restore a
 * detached node, and set element props. Every operation addresses
 * nodes by their stable id (explicit or path-derived), fails
 * closed on unknown ids, and refuses to move a container into its
 * own subtree. The caller persists the returned document; the
 * profile/base document is never mutated.
 * Contract: .agents/notes/plans/declarative-layout.md
 */

interface Located {
  node: LayoutNode;
  path: string;
  parent: LayoutNode | null;
  index: number;
}

function childrenOf(node: LayoutNode): LayoutNode[] {
  if ('children' in node) return node.children;
  if ('panes' in node) return node.panes.map((pane) => pane.node);
  return [];
}

function locate(
  node: LayoutNode,
  path: string,
  parent: LayoutNode | null,
  index: number,
  id: string,
): Located | null {
  if (layoutNodeId(node, path) === id) return { node, path, parent, index };
  const kids = childrenOf(node);
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i];
    if (!child) continue;
    const childPath = 'children' in node ? `${path}.children[${i}]` : `${path}.panes[${i}].node`;
    const found = locate(child, childPath, node, i, id);
    if (found) return found;
  }
  return null;
}

function locateInDocument(document: LayoutDocument, id: string): Located {
  const found = locate(document.root, '$.root', null, -1, id);
  if (!found) throw new Error(`layout edit: no node with id "${id}"`);
  return found;
}

function containsId(node: LayoutNode, path: string, id: string): boolean {
  return locate(node, path, null, -1, id) !== null;
}

/** Rebuild the tree with `replace` applied to the node at `targetPath`. */
function rebuild(
  node: LayoutNode,
  path: string,
  targetPath: string,
  replace: (node: LayoutNode) => LayoutNode | null,
): LayoutNode | null {
  if (path === targetPath) return replace(node);
  if ('children' in node) {
    const children: LayoutNode[] = [];
    node.children.forEach((child, i) => {
      const next = rebuild(child, `${path}.children[${i}]`, targetPath, replace);
      if (next) children.push(next);
    });
    return { ...node, children };
  }
  if ('panes' in node) {
    const panes = node.panes.flatMap((pane, i) => {
      const next = rebuild(pane.node, `${path}.panes[${i}].node`, targetPath, replace);
      return next ? [{ ...pane, node: next }] : [];
    });
    return { ...node, panes };
  }
  return node;
}

function withRoot(document: LayoutDocument, root: LayoutNode): LayoutDocument {
  return { ...document, root };
}

function insertInto(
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

let instanceCounter = 0;

/** Add an element (chrome or `panel:<id>`) into a container. */
export function addLayoutElement(
  document: LayoutDocument,
  containerId: string,
  elementId: string,
  index?: number,
): LayoutDocument {
  instanceCounter += 1;
  const child: LayoutNode = {
    element: elementId,
    id: `${elementId}-${instanceCounter}`,
  };
  return insertInto(document, containerId, child, index);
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

/** Restore a detached node into a container. */
export function restoreLayoutNode(
  document: LayoutDocument,
  detachedId: string,
  containerId: string,
  index?: number,
): LayoutDocument {
  const detached = document.detached ?? [];
  const at = detached.findIndex((node, i) => layoutNodeId(node, `$.detached[${i}]`) === detachedId);
  const node = detached[at];
  if (!node) throw new Error(`layout edit: no detached node with id "${detachedId}"`);
  const rest = detached.filter((_, i) => i !== at);
  return insertInto(
    { ...document, detached: rest.length ? rest : undefined },
    containerId,
    node,
    index,
  );
}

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

/** Every container id in the tree, in document order (drop targets). */
export function layoutContainerIds(document: LayoutDocument): string[] {
  const ids: string[] = [];
  const walk = (node: LayoutNode, path: string) => {
    if ('children' in node) {
      ids.push(layoutNodeId(node, path));
      node.children.forEach((child, i) => {
        walk(child, `${path}.children[${i}]`);
      });
    }
    if ('panes' in node) {
      node.panes.forEach((pane, i) => {
        walk(pane.node, `${path}.panes[${i}].node`);
      });
    }
  };
  walk(document.root, '$.root');
  return ids;
}
