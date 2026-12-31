import type { BoundsMode } from './bounds-mode';
import { geometricNodeBounds } from './geometric-node-bounds';
import type { VectorNode } from './model-entities';
import { widestStrokeWidth } from './widest-stroke-width';

export function nodeBounds(
  node: VectorNode,
  mode: BoundsMode = 'geometric',
): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const geometric = geometricNodeBounds(node);
  if (mode !== 'preview') return geometric;
  const pad = widestStrokeWidth(node) / 2;
  return {
    x: geometric.x - pad,
    y: geometric.y - pad,
    width: geometric.width + pad * 2,
    height: geometric.height + pad * 2,
  };
}
