import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

export interface LayoutDiagnostic {
  kind: 'unknown-element' | 'duplicate-id' | 'missing-window-area';
  path: string;
  detail: string;
}

/**
 * Honest diagnostics, never a crash: unknown elements render as a
 * labelled placeholder in edit mode / nothing in normal mode and are
 * reported here; duplicate ids break patch-by-id; a tree without a
 * window-area cannot show panels.
 */
export function collectLayoutDiagnostics(
  document: LayoutDocument,
  knownElements: ReadonlySet<string>,
): LayoutDiagnostic[] {
  const diagnostics: LayoutDiagnostic[] = [];
  const seenIds = new Set<string>();
  let windowAreas = 0;
  const walk = (node: LayoutNode, path: string) => {
    if (node.id) {
      if (seenIds.has(node.id)) {
        diagnostics.push({ kind: 'duplicate-id', path, detail: node.id });
      }
      seenIds.add(node.id);
    }
    if ('element' in node && !knownElements.has(node.element)) {
      diagnostics.push({ kind: 'unknown-element', path, detail: node.element });
    }
    if ('windowArea' in node) windowAreas += 1;
    if ('children' in node)
      node.children.forEach((child, i) => {
        walk(child, `${path}.children[${i}]`);
      });
    if ('panes' in node)
      node.panes.forEach((pane, i) => {
        walk(pane.node, `${path}.panes[${i}].node`);
      });
  };
  walk(document.root, '$.root');
  document.detached?.forEach((node, i) => {
    walk(node, `$.detached[${i}]`);
  });
  if (windowAreas === 0) {
    diagnostics.push({
      kind: 'missing-window-area',
      path: '$.root',
      detail: 'no window-area node',
    });
  }
  return diagnostics;
}
