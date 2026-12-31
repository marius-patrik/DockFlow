import type { Vec, VectorDocument } from '../model';
import { dist } from './dist';

/** Nearest open-path endpoint within tolerance (Pen continue target). */
export function findOpenEndpoint(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
): { nodeId: string; subpathIndex: number; atStart: boolean; point: Vec } | null {
  let best: {
    nodeId: string;
    subpathIndex: number;
    atStart: boolean;
    point: Vec;
    d: number;
  } | null = null;
  for (const node of doc.nodes) {
    if (node.kind !== 'path' || !node.visible || node.locked) continue;
    node.subpaths.forEach((sp, subpathIndex) => {
      if (sp.closed || sp.anchors.length === 0) return;
      const firstAnchor = sp.anchors[0];
      const lastAnchor = sp.anchors[sp.anchors.length - 1];
      if (!firstAnchor || !lastAnchor) return;
      const ends = [
        { atStart: true, point: firstAnchor.point },
        { atStart: false, point: lastAnchor.point },
      ];
      for (const end of ends) {
        const d = dist(point, end.point);
        if (d <= tolerance && (!best || d < best.d))
          best = { nodeId: node.id, subpathIndex, ...end, d };
      }
    });
  }
  const found = best as unknown as {
    nodeId: string;
    subpathIndex: number;
    atStart: boolean;
    point: Vec;
    d: number;
  } | null;
  return found
    ? {
        nodeId: found.nodeId,
        subpathIndex: found.subpathIndex,
        atStart: found.atStart,
        point: found.point,
      }
    : null;
}
