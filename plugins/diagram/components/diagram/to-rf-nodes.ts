import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { DiagramNode, VisualModel } from '@dockflow/plugin-diagram/functions/diagram-model';
import type { DNode } from './diagram-types';
export function toRfNodes(model: VisualModel, selectedIds = new Set<string>()): DNode[] {
  const depth = (node: DiagramNode): number => {
    let value = 0;
    let current: DiagramNode | undefined = node;
    while (current?.parentId) {
      value += 1;
      current = model.nodes.find((candidate) => candidate.id === current?.parentId);
    }
    return value;
  };
  // React Flow requires parents before children.
  return [...model.nodes]
    .sort((a, b) => depth(a) - depth(b))
    .map((node) =>
      omitUndefined({
        id: node.id,
        type: 'diagram' as const,
        position: { x: node.x, y: node.y },
        width: node.width,
        height: node.height,
        parentId: node.parentId,
        selected: selectedIds.has(node.id),
        data: {
          label: node.label,
          shape: node.shape,
          fill: node.fill,
          stroke: node.stroke,
          textColor: node.textColor,
          fontSize: node.fontSize,
        },
      }),
    );
}
