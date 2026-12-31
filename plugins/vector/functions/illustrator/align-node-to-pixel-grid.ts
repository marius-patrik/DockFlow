import { nodeBounds, translateNode, type VectorNode } from './model';
import { snapToPixel } from './snap-to-pixel';

/** Translate a node so its bounds land on whole pixels (point = pixel at 72dpi export). */
export function alignNodeToPixelGrid(node: VectorNode): VectorNode {
  const bounds = nodeBounds(node);
  return translateNode(node, snapToPixel(bounds.x) - bounds.x, snapToPixel(bounds.y) - bounds.y);
}
