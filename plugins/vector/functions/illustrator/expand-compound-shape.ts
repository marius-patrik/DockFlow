import type { VectorNode } from './model';

/** Expand a compound shape group to a plain path of its result rings. */
export function expandCompoundShape(node: VectorNode): VectorNode | null {
  if (node.kind !== 'group' || !node.compoundShape) return null;
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: node.compoundShape.rings.map((ring) => ({
      closed: true,
      anchors: ring.map((point) => ({ point })),
    })),
    fillRule: 'evenodd',
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
    layerId: node.layerId,
  };
}
