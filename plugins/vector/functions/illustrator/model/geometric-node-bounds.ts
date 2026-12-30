import { flattenSubpath } from './flatten-subpath';
import type { VectorNode } from './model-entities';
import { nodeSubpaths } from './node-subpaths';

export function geometricNodeBounds(node: VectorNode): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (node.kind === 'text' && node.mode === 'area' && node.width && node.height) {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'symbol') {
    return { x: node.x, y: node.y, width: node.width, height: node.height };
  }
  if (node.kind === 'group') {
    const boxes = node.children.filter((c) => c.visible).map(geometricNodeBounds);
    if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
      x,
      y,
      width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
      height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
    };
  }
  const pts = nodeSubpaths(node).flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
