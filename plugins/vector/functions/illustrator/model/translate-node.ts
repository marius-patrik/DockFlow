import type { VectorNode } from './model-entities';
import type { Vec } from './model-types';

export function translateNode(node: VectorNode, dx: number, dy: number): VectorNode {
  if (node.kind === 'group') {
    return {
      ...node,
      children: node.children.map((child) => translateNode(child, dx, dy)),
      // Linked masks move with the artwork; unlinked masks stay put.
      opacityMask:
        node.opacityMask && node.opacityMask.linked
          ? {
              ...node.opacityMask,
              nodes: node.opacityMask.nodes.map((n) => translateNode(n, dx, dy)),
            }
          : node.opacityMask,
    };
  }
  if (node.kind === 'path') {
    const move = (v?: Vec) => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
    return {
      ...node,
      subpaths: node.subpaths.map((sp) => ({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: move(a.point) as Vec,
          inHandle: move(a.inHandle),
          outHandle: move(a.outHandle),
        })),
      })),
    };
  }
  return { ...node, x: node.x + dx, y: node.y + dy };
}
