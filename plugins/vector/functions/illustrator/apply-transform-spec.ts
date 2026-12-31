import { boundsOf } from './bounds-of';
import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import type { VectorDocument, VectorNode } from './model';
import { multiplyMatrix } from './multiply-matrix';
import { rotateMatrix } from './rotate-matrix';
import { scaleMatrix } from './scale-matrix';
import type { TransformSpec } from './selection-transform';
import { shearMatrix } from './shear-matrix';
import { transformNode } from './transform-node';
import { translateMatrix } from './translate-matrix';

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

/**
 * Apply a transform spec to the selection about its bounds centre.
 * `copy` duplicates first (Transform Again with copy). Stroke weights
 * scale when the document preference / override says so.
 */
export function applyTransformSpec(
  doc: VectorDocument,
  ids: string[],
  spec: TransformSpec,
  options: { scaleStrokes?: boolean | undefined } = {},
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  const bounds = boundsOf(targets, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric') ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  let matrix = translateMatrix(spec.dx, spec.dy);
  matrix = multiplyMatrix(matrix, rotateMatrix(spec.rotation, centre));
  matrix = multiplyMatrix(matrix, shearMatrix(spec.shear, 'horizontal', centre));
  matrix = multiplyMatrix(matrix, scaleMatrix(spec.scaleX, spec.scaleY, centre));
  const scaleStrokes = options.scaleStrokes ?? doc.viewPrefs.scaleStrokesAndEffects;
  const factor = Math.sqrt(Math.abs(spec.scaleX * spec.scaleY)) || 1;
  const finish = (node: VectorNode): VectorNode => {
    const moved = transformNode(node, matrix);
    return scaleStrokes && factor !== 1 ? scaleStrokeWeights(moved, factor) : moved;
  };
  if (spec.copy) {
    const copies = targets.map((n) => finish(cloneNodeWithNewIds(n)));
    return {
      document: { ...doc, nodes: [...doc.nodes, ...copies] },
      nodeIds: copies.map((c) => c.id),
    };
  }
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (set.has(n.id) ? finish(n) : n)) },
    nodeIds: ids,
  };
}
