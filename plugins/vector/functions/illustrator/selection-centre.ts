import { nodeBounds, type Vec, type VectorNode } from './model';

export const selectionCentre = (nodes: VectorNode[]): Vec => {
  const boxes = nodes.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: (x + right) / 2, y: (y + bottom) / 2 };
};
