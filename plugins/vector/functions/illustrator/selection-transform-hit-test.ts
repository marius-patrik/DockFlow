import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { pointInPolygon } from './point-in-polygon';
import { rectContains } from './rect-contains';
import { selectableTopLevel } from './selectable-top-level';
import { segmentDistance } from './selection-transform-segment-distance';

/**
 * Hit test honouring the selection preferences: tolerance in points
 * (screen px / zoom), object-selection-by-path-only skips fill hits.
 */
export function hitTest(
  doc: VectorDocument,
  point: Vec,
  options: { tolerance?: number | undefined; pathOnly?: boolean | undefined } = {},
): VectorNode | null {
  const tolerance = options.tolerance ?? doc.viewPrefs.selectionTolerance;
  const pathOnly = options.pathOnly ?? doc.viewPrefs.objectSelectionByPathOnly;
  const selectable = new Set(selectableTopLevel(doc));
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (node === undefined) continue;
    if (!selectable.has(node.id)) continue;
    const outlines = nodeSubpaths(node).map((sp) => flattenSubpath(sp, 16));
    let onPath = false;
    let inside = false;
    for (const ring of outlines) {
      for (let s = 0; s + 1 < ring.length; s++) {
        const ringA = ring[s];
        const ringB = ring[s + 1];
        if (ringA && ringB && segmentDistance(point, ringA, ringB).distance <= tolerance)
          onPath = true;
      }
      if (ring.length > 2 && pointInPolygon(point, ring)) inside = true;
    }
    if (onPath || (inside && !pathOnly)) return node;
    const b = nodeBounds(node);
    if (
      !pathOnly &&
      outlines.length === 0 &&
      rectContains(
        {
          x: b.x - tolerance,
          y: b.y - tolerance,
          width: b.width + tolerance * 2,
          height: b.height + tolerance * 2,
        },
        point,
      )
    )
      return node;
  }
  return null;
}
