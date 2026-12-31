import type { Vec, VectorDocument } from './model';
import type { SnapResult } from './selection-transform';
import { smartSnap } from './smart-snap';

/**
 * Smart-guide snapped drag delta: offer each moving point (selection
 * bounds corners/centre, or the dragged anchors) to `smartSnap` at its
 * moved position and adjust the delta so the best snap lands exactly.
 */
export function snappedMoveDelta(
  doc: VectorDocument,
  movingPoints: Vec[],
  delta: Vec,
  tolerance: number,
  excludeIds: string[] = [],
): { delta: Vec; snap: SnapResult | null } {
  let best: { delta: Vec; snap: SnapResult; correction: number } | null = null;
  for (const moving of movingPoints) {
    const moved = { x: moving.x + delta.x, y: moving.y + delta.y };
    const snap = smartSnap(doc, moved, tolerance, excludeIds);
    if (!snap) continue;
    const correction = Math.hypot(snap.point.x - moved.x, snap.point.y - moved.y);
    if (!best || correction < best.correction) {
      best = {
        delta: { x: delta.x + snap.point.x - moved.x, y: delta.y + snap.point.y - moved.y },
        snap,
        correction,
      };
    }
  }
  return best ? { delta: best.delta, snap: best.snap } : { delta, snap: null };
}
