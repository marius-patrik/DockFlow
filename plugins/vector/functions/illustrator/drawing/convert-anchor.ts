import type { Anchor, Vec } from '../model';
import { dist } from './dist';

/**
 * Alt-click conversion: smooth → corner (handles dropped), corner
 * with a drag → broken handles, plain corner → smooth from neighbours.
 */
export function convertAnchor(
  anchor: Anchor,
  neighbours: { prev?: Vec | undefined; next?: Vec | undefined } = {},
  dragTo?: Vec,
): Anchor {
  if (dragTo && dist(dragTo, anchor.point) >= 1) {
    // Dragging a handle independently breaks symmetry.
    return { point: anchor.point, outHandle: dragTo, inHandle: anchor.inHandle };
  }
  if (anchor.smooth || anchor.inHandle || anchor.outHandle) return { point: anchor.point };
  const prev = neighbours.prev ?? anchor.point;
  const next = neighbours.next ?? anchor.point;
  const dx = (next.x - prev.x) / 6;
  const dy = (next.y - prev.y) / 6;
  if (Math.hypot(dx, dy) < 0.01) return { point: anchor.point };
  return {
    point: anchor.point,
    smooth: true,
    inHandle: { x: anchor.point.x - dx, y: anchor.point.y - dy },
    outHandle: { x: anchor.point.x + dx, y: anchor.point.y + dy },
  };
}
