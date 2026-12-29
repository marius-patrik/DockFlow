import type { DNode } from '@/components/diagram/diagram-types';

/** Canvas-absolute position of a node: its own offset plus every ancestor group's. */
export function absolutePosition(node: DNode, all: DNode[]): { x: number; y: number } {
  let { x, y } = node.position;
  let parentId = node.parentId;
  while (parentId) {
    const parent = all.find((candidate) => candidate.id === parentId);
    if (!parent) break;
    x += parent.position.x;
    y += parent.position.y;
    parentId = parent.parentId;
  }
  return { x, y };
}
