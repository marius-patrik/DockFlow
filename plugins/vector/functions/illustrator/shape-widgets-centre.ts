import type { Vec } from './model';
import type { ShapeNode } from './shapes';

export function centre(node: ShapeNode): Vec {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}
