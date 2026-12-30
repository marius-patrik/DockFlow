import type { VectorNode } from './model-entities';
import type { Subpath } from './model-types';
import { shapeToSubpaths } from './shape-to-subpaths';

export function nodeSubpaths(node: VectorNode): Subpath[] {
  if (node.kind === 'path') return node.subpaths;
  if (node.kind === 'shape') return shapeToSubpaths(node);
  if (node.kind === 'group') return node.children.flatMap((child) => nodeSubpaths(child));
  if (node.kind === 'symbol' || node.kind === 'image') {
    // Instance/placed-image box; evaluated artwork comes from evaluateDocument.
    return [
      {
        closed: true,
        anchors: [
          { point: { x: node.x, y: node.y } },
          { point: { x: node.x + node.width, y: node.y } },
          { point: { x: node.x + node.width, y: node.y + node.height } },
          { point: { x: node.x, y: node.y + node.height } },
        ],
      },
    ];
  }
  return (node.glyphSubpaths ?? []).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: { x: node.x + a.point.x * node.fontSize, y: node.y - a.point.y * node.fontSize },
      inHandle: a.inHandle
        ? { x: node.x + a.inHandle.x * node.fontSize, y: node.y - a.inHandle.y * node.fontSize }
        : undefined,
      outHandle: a.outHandle
        ? { x: node.x + a.outHandle.x * node.fontSize, y: node.y - a.outHandle.y * node.fontSize }
        : undefined,
    })),
  }));
}
