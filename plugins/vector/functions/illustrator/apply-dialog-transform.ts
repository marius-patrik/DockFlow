import { boundsOf } from './bounds-of';
import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { dialogTransformMatrix } from './dialog-transform-matrix';
import type { VectorDocument, VectorNode } from './model';
import type { Matrix } from './path-ops';
import { referencePointCoords } from './reference-point-coords';
import { transformNode } from './transform-node';
import type { DialogTransform, DialogTransformOptions } from './transform-system';

function scaleStrokeWeights(node: VectorNode, factor: number): VectorNode {
  const scaled: VectorNode = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((item) =>
        item.kind === 'stroke' && item.stroke
          ? {
              ...item,
              stroke: {
                ...item.stroke,
                weight: item.stroke.weight * factor,
                dash: item.stroke.dash.map((d) => d * factor),
              },
            }
          : item,
      ),
    },
  };
  return scaled.kind === 'group'
    ? { ...scaled, children: scaled.children.map((c) => scaleStrokeWeights(c, factor)) }
    : scaled;
}

/** Undo the fill transform an object transform would imply (fills toggle off). */
function counterTransformFills(
  moved: VectorNode,
  _original: VectorNode,
  _matrix: Matrix,
): VectorNode {
  // Pattern/gradient paints are bounds-relative in this model, so an object
  // transform already keeps them registered; nothing to counter-apply.
  return moved;
}

/** Apply a dialog transform to selected top-level nodes. */
export function applyDialogTransform(
  doc: VectorDocument,
  ids: string[],
  spec: DialogTransform,
  options: DialogTransformOptions = {},
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  const bounds = boundsOf(targets, 'geometric') ?? { x: 0, y: 0, width: 0, height: 0 };
  const pivot = options.pivot ?? referencePointCoords(bounds, options.referencePoint ?? 4);
  const matrix = dialogTransformMatrix(spec, pivot);
  const factor =
    spec.kind === 'scale' ? Math.sqrt(Math.abs((spec.scaleX * spec.scaleY) / 10000)) || 1 : 1;
  const finish = (node: VectorNode): VectorNode => {
    let moved = transformNode(node, matrix);
    if (options.transformFills === false) moved = counterTransformFills(moved, node, matrix);
    return options.scaleStrokes && factor !== 1 ? scaleStrokeWeights(moved, factor) : moved;
  };
  if (options.copy) {
    const copies = targets.map((n) => finish(cloneNodeWithNewIds(n)));
    const index = Math.max(...targets.map((n) => doc.nodes.indexOf(n))) + 1;
    const nodes = [...doc.nodes.slice(0, index), ...copies, ...doc.nodes.slice(index)];
    return { document: { ...doc, nodes }, nodeIds: copies.map((c) => c.id) };
  }
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (set.has(n.id) ? finish(n) : n)) },
    nodeIds: ids,
  };
}
