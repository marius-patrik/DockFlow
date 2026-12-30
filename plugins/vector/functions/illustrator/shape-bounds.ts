import { liveShapeSubpaths } from './live-shape-subpaths';
import type { ShapeNode } from './shapes';

/** Geometric bounds ignore stroke; preview bounds include half stroke. */
export function shapeBounds(
  node: ShapeNode,
  mode: 'geometric' | 'preview' = 'geometric',
  strokeWidth = 0,
): { x: number; y: number; width: number; height: number } {
  const pts = liveShapeSubpaths(node).flatMap((sp) => sp.anchors.map((a) => a.point));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = mode === 'preview' ? strokeWidth / 2 : 0;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return {
    x,
    y,
    width: Math.max(...xs) - Math.min(...xs) + pad * 2,
    height: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
}
