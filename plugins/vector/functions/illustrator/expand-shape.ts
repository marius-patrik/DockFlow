import { liveShapeSubpaths } from './live-shape-subpaths';
import type { VectorNode } from './model';
import type { ShapeNode } from './shapes';

/** Expand Shape: regular path preserving appearance and layer. */
export function expandShape(node: ShapeNode): VectorNode {
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths: liveShapeSubpaths(node),
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
    altText: node.altText,
    decorative: node.decorative,
    hyperlink: node.hyperlink,
    layerId: node.layerId,
  };
}
