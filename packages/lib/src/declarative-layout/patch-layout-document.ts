import { layoutNodeId } from './layout-node-id';
import { parseLayoutDocument } from './parse-layout-document';
import type { LayoutDocument, LayoutNode } from './types';

/**
 * Patch-by-id (PLAN 27): a child profile layer replaces subtrees of
 * its parent's tree by node id — a variant (VS Code with the sidebar
 * on the right) is one small patch, not a copied tree. A `null`
 * patch removes the node (absence, not a hidden flag); a node patch
 * is parsed fail-closed through the document parser. Ids that match
 * nothing are reported in `missing`, never silently dropped, so a
 * stale patch is visible in diagnostics. The base document is never
 * mutated. Pure.
 */
export interface LayoutPatchResult {
  document: LayoutDocument;
  /** Patch ids that matched a node, in patch order. */
  applied: string[];
  /** Patch ids with no matching node in the base tree. */
  missing: string[];
}

function parsePatchNode(id: string, value: unknown): LayoutNode {
  try {
    return parseLayoutDocument({ kind: 'layout', version: 1, root: value }).root;
  } catch (error) {
    throw new Error(
      `layout patch "${id}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function patchLayoutDocument(
  base: LayoutDocument,
  patch: Record<string, unknown>,
): LayoutPatchResult {
  const replacements = new Map<string, LayoutNode | null>();
  for (const [id, value] of Object.entries(patch)) {
    replacements.set(id, value === null ? null : parsePatchNode(id, value));
  }
  const applied: string[] = [];

  const rebuild = (node: LayoutNode, path: string): LayoutNode | null => {
    const id = layoutNodeId(node, path);
    if (replacements.has(id)) {
      applied.push(id);
      return replacements.get(id) ?? null;
    }
    if ('children' in node) {
      const children = node.children.flatMap((child, i) => {
        const next = rebuild(child, `${path}.children[${i}]`);
        return next ? [next] : [];
      });
      return { ...node, children };
    }
    if ('panes' in node) {
      const panes = node.panes.flatMap((pane, i) => {
        const next = rebuild(pane.node, `${path}.panes[${i}].node`);
        return next ? [{ ...pane, node: next }] : [];
      });
      return { ...node, panes };
    }
    return node;
  };

  const root = rebuild(base.root, '$.root');
  if (!root) throw new Error('layout patch: removing the root node leaves no tree');
  const detached = (base.detached ?? []).flatMap((node, i) => {
    const next = rebuild(node, `$.detached[${i}]`);
    return next ? [next] : [];
  });
  const appliedSet = new Set(applied);
  return {
    document: {
      ...base,
      root,
      detached: detached.length ? detached : undefined,
    },
    applied,
    missing: Object.keys(patch).filter((id) => !appliedSet.has(id)),
  };
}
