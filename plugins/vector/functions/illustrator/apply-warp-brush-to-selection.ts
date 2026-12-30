import { applyWarpBrush } from './apply-warp-brush';
import { mapNodesById } from './map-nodes-by-id';
import { shapeToSubpaths, type Vec, type VectorDocument } from './model';
import type { WarpBrushTool } from './warp-brush';

export function applyWarpBrushToSelection(
  doc: VectorDocument,
  ids: string[],
  centre: Vec,
  radius: number,
  tool: WarpBrushTool,
  strength: number,
  delta: Vec,
): VectorDocument {
  return {
    ...doc,
    nodes: mapNodesById(doc.nodes, new Set(ids), (node) => {
      if (node.kind !== 'path' && node.kind !== 'shape') return node;
      const subpaths =
        node.kind === 'path'
          ? node.subpaths
          : // Shapes convert to paths under the warp tools.
            shapeToSubpaths(node);
      return {
        kind: 'path' as const,
        id: node.id,
        name: node.name,
        subpaths: applyWarpBrush(subpaths, centre, radius, tool, strength, delta),
        appearance: node.appearance,
        visible: node.visible,
        locked: node.locked,
      };
    }),
  };
}
