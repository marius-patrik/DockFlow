import { GROUP_HEADER, GROUP_PADDING } from './layout-constants';
import type { DiagramNode, VisualModel } from './types';

/** Resize/reposition groups around their (already positioned) children. */
export function fitGroups(model: VisualModel): void {
  const groups = model.nodes
    .filter((node) => node.shape === 'group')
    .sort((a, b) => depthOf(model, b) - depthOf(model, a));
  for (const group of groups) {
    const children = model.nodes.filter((node) => node.parentId === group.id);
    if (children.length === 0) continue;
    const minX = Math.min(...children.map((node) => node.x));
    const minY = Math.min(...children.map((node) => node.y));
    const maxX = Math.max(...children.map((node) => node.x + node.width));
    const maxY = Math.max(...children.map((node) => node.y + node.height));
    // Children are parent-relative; shift them so the group box hugs them.
    const shiftX = GROUP_PADDING - minX;
    const shiftY = GROUP_PADDING + GROUP_HEADER - minY;
    for (const child of children) {
      child.x += shiftX;
      child.y += shiftY;
    }
    group.width = maxX - minX + GROUP_PADDING * 2;
    group.height = maxY - minY + GROUP_PADDING * 2 + GROUP_HEADER;
  }
}

function depthOf(model: VisualModel, node: DiagramNode): number {
  let depth = 0;
  let current: DiagramNode | undefined = node;
  while (current?.parentId) {
    depth += 1;
    current = model.nodes.find((candidate) => candidate.id === current?.parentId);
  }
  return depth;
}

// ---------------------------------------------------------------------------
// Visual templates (created as new diagrams; code generated from the model)
