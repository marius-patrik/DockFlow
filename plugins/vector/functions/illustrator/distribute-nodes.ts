import { nodeBounds, type VectorNode } from './model';
import { transformNode } from './transform-node';
import { translateMatrix } from './translate-matrix';

/** Distribute centres evenly between the outermost objects. */
export function distributeNodes(
  nodes: VectorNode[],
  axis: 'horizontal' | 'vertical',
): VectorNode[] {
  if (nodes.length < 3) return nodes;
  const centres = nodes.map((n) => {
    const b = nodeBounds(n);
    return axis === 'horizontal' ? b.x + b.width / 2 : b.y + b.height / 2;
  });
  const order = nodes.map((_, i) => i).sort((a, b) => (centres[a] ?? 0) - (centres[b] ?? 0));
  const first = centres[order[0] ?? 0] ?? 0;
  const last = centres[order[order.length - 1] ?? 0] ?? 0;
  const step = (last - first) / (nodes.length - 1);
  const deltas = new Array<number>(nodes.length).fill(0);
  order.forEach((nodeIndex, rank) => {
    deltas[nodeIndex] = first + step * rank - (centres[nodeIndex] ?? 0);
  });
  return nodes.map((node, i) =>
    transformNode(
      node,
      axis === 'horizontal'
        ? translateMatrix(deltas[i] ?? 0, 0)
        : translateMatrix(0, deltas[i] ?? 0),
    ),
  );
}
