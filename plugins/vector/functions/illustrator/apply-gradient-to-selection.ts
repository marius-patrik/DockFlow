import type { GradientPaint, VectorDocument } from './model';
import { setGradientOnNode } from './set-gradient-on-node';

export function applyGradientToSelection(
  doc: VectorDocument,
  nodeIds: string[],
  paint: GradientPaint,
  target: 'fill' | 'stroke' = 'fill',
): VectorDocument {
  let next = doc;
  for (const nodeId of nodeIds) {
    const node = next.nodes.find((n) => n.id === nodeId);
    const item = node?.appearance.items.find((i) => i.kind === target);
    next = setGradientOnNode(next, nodeId, item?.id ?? null, paint);
  }
  return next;
}
