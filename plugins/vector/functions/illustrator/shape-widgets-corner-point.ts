import type { Vec } from './model';
import type { ShapeNode } from './shapes';

export function cornerPoint(node: ShapeNode, index: number): Vec {
  const cx = index === 1 || index === 2 ? node.x + node.width : node.x;
  const cy = index >= 2 ? node.y + node.height : node.y;
  return { x: cx, y: cy };
}
