import type { Appearance, Paint, VectorNode } from '../model';

export function mapNodePaints(
  nodes: VectorNode[],
  fn: (paint: Paint) => Paint,
  appearanceFn?: (appearance: Appearance) => Appearance,
): VectorNode[] {
  return nodes.map((node) => {
    const appearance = appearanceFn
      ? appearanceFn(node.appearance)
      : {
          ...node.appearance,
          items: node.appearance.items.map((item) => ({ ...item, paint: fn(item.paint) })),
        };
    if (node.kind === 'group')
      return {
        ...node,
        appearance,
        children: mapNodePaints(node.children, fn, appearanceFn),
        opacityMask: node.opacityMask
          ? { ...node.opacityMask, nodes: mapNodePaints(node.opacityMask.nodes, fn, appearanceFn) }
          : undefined,
      };
    return { ...node, appearance };
  });
}
