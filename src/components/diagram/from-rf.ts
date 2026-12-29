import type { DiagramComment, Direction, VisualModel } from '@/lib/diagram-model';
import type { DEdge, DNode } from './diagram-types';
export function fromRf(
  nodes: DNode[],
  edges: DEdge[],
  direction: Direction,
  extraLines: string[],
  comments?: DiagramComment[],
): VisualModel {
  return {
    direction,
    extraLines,
    comments,
    nodes: nodes.map((node) => ({
      id: node.id,
      label: node.data.label,
      shape: node.data.shape,
      x: node.position.x,
      y: node.position.y,
      width: node.width ?? node.measured?.width ?? 140,
      height: node.height ?? node.measured?.height ?? 52,
      parentId: node.parentId,
      fill: node.data.fill,
      stroke: node.data.stroke,
      textColor: node.data.textColor,
      fontSize: node.data.fontSize,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.data?.label,
      line: edge.data?.line ?? 'solid',
      arrow: edge.data?.arrow ?? 'arrow',
      routing: edge.data?.routing ?? 'bezier',
      stroke: edge.data?.stroke,
      strokeWidth: edge.data?.strokeWidth,
      sourceHandle: edge.sourceHandle ?? undefined,
      targetHandle: edge.targetHandle ?? undefined,
    })),
  };
}
