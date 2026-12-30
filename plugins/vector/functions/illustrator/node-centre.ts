import { nodeBounds, type Vec, type VectorNode } from './model';

export const nodeCentre = (node: VectorNode): Vec => {
  const b = nodeBounds(node);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
