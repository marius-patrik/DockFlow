import type { VectorNode } from './model-entities';

/** Widest visible stroke on a node (preview bounds pad by half of it). */
export function widestStrokeWidth(node: VectorNode): number {
  const own = Math.max(
    0,
    ...node.appearance.items
      .filter((item) => item.kind === 'stroke' && item.visible)
      .map((item) => item.stroke?.weight ?? 0),
  );
  if (node.kind !== 'group') return own;
  return Math.max(own, ...node.children.filter((c) => c.visible).map(widestStrokeWidth));
}
