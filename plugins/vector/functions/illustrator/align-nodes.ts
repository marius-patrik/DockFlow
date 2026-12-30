import { nodeBounds, type VectorNode } from './model';
import type { AlignMode } from './path-ops';
import { transformNode } from './transform-node';
import { translateMatrix } from './translate-matrix';

/** Align to the selection bounds (Illustrator default align-to-selection). */
export function alignNodes(nodes: VectorNode[], mode: AlignMode): VectorNode[] {
  if (nodes.length < 2) return nodes;
  const boxes = nodes.map((node) => nodeBounds(node));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return nodes.map((node, i) => {
    const b = boxes[i];
    if (!b) return node;
    const dx =
      mode === 'left'
        ? left - b.x
        : mode === 'right'
          ? right - (b.x + b.width)
          : mode === 'centre-x'
            ? (left + right) / 2 - (b.x + b.width / 2)
            : 0;
    const dy =
      mode === 'top'
        ? top - b.y
        : mode === 'bottom'
          ? bottom - (b.y + b.height)
          : mode === 'centre-y'
            ? (top + bottom) / 2 - (b.y + b.height / 2)
            : 0;
    return transformNode(node, translateMatrix(dx, dy));
  });
}
