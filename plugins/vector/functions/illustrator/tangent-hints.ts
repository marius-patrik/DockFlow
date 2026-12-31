import type { TangentHint } from './drawing-finish';
import { dist } from './drawing-finish-dist';
import { nodeSubpaths, type Vec, type VectorDocument } from './model';

/** Tangent directions at every anchor (handle direction, else chord). */
export function tangentHints(doc: VectorDocument): TangentHint[] {
  const hints: TangentHint[] = [];
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    for (const sp of nodeSubpaths(node)) {
      const n = sp.anchors.length;
      for (let i = 0; i < n; i++) {
        const anchor = sp.anchors[i];
        if (anchor === undefined) continue;
        // Handle direction is the curve tangent; a corner anchor has
        // two tangents, one per incident segment.
        const directions: Vec[] = [];
        const handle = anchor.outHandle ?? anchor.inHandle;
        if (handle && dist(handle, anchor.point) > 1e-9)
          directions.push({ x: handle.x - anchor.point.x, y: handle.y - anchor.point.y });
        if (n > 1) {
          const prev = sp.anchors[(i - 1 + n) % n]?.point ?? anchor.point;
          const next = sp.anchors[(i + 1) % n]?.point ?? anchor.point;
          if (sp.closed || i > 0)
            directions.push({ x: anchor.point.x - prev.x, y: anchor.point.y - prev.y });
          if (sp.closed || i < n - 1)
            directions.push({ x: next.x - anchor.point.x, y: next.y - anchor.point.y });
        }
        for (const direction of directions) {
          const len = Math.hypot(direction.x, direction.y);
          if (len < 1e-9) continue;
          const unit = { x: direction.x / len, y: direction.y / len };
          if (
            hints.some(
              (h) =>
                dist(h.anchor, anchor.point) < 1e-9 &&
                Math.abs(Math.abs(h.direction.x * unit.x + h.direction.y * unit.y) - 1) < 1e-9,
            )
          )
            continue;
          hints.push({ anchor: anchor.point, direction: unit, label: `${node.name} tangent` });
        }
      }
    }
  }
  return hints;
}
