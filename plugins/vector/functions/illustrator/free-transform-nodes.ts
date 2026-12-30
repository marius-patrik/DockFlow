import type { Bounds, FreeTransformHandle, FreeTransformModifiers } from './drawing-finish';
import { freeTransformMatrix } from './free-transform-matrix';
import { identityMatrix } from './identity-matrix';
import { nodeBounds, type Vec, type VectorDocument } from './model';
import type { Matrix } from './path-ops';
import { transformNode } from './transform-node';

/** Apply a Free Transform handle drag to the selected nodes. */
export function freeTransformNodes(
  doc: VectorDocument,
  ids: string[],
  handle: FreeTransformHandle,
  to: Vec,
  modifiers: FreeTransformModifiers = {},
): { document: VectorDocument; matrix: Matrix; bounds: Bounds } {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length === 0)
    return { document: doc, matrix: identityMatrix(), bounds: { x: 0, y: 0, width: 0, height: 0 } };
  const boxes = selected.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const bounds: Bounds = {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  };
  const matrix = freeTransformMatrix(bounds, handle, to, modifiers);
  return {
    document: {
      ...doc,
      nodes: doc.nodes.map((n) => (ids.includes(n.id) ? transformNode(n, matrix) : n)),
    },
    matrix,
    bounds,
  };
}
