import { flattenSubpath, nodeSubpaths, type VectorDocument, type VectorNode } from '../model';
import { evaluateNodes } from './evaluate-nodes';
import type { MaskShape } from './evaluate-types';
import { luminanceOf } from './luminance-of';

export function maskShapesOf(nodes: VectorNode[], doc: VectorDocument): MaskShape[] {
  const shapes: MaskShape[] = [];
  for (const evaluated of evaluateNodes(doc, nodes, { opacity: 1 })) {
    const luminance = luminanceOf(evaluated.node, doc);
    for (const sp of nodeSubpaths(evaluated.node)) {
      if (!sp.closed) continue;
      shapes.push({
        points: flattenSubpath(sp),
        luminance,
        opacity: evaluated.node.appearance.opacity,
      });
    }
  }
  return shapes;
}
