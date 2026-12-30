import type { CadDrawingView } from '../../cad-types';
import { clipSegmentToRect } from './clip-segment-to-rect';
import type { Segment, Vec2 } from './drawing-types';

/** Remove the broken interval and shift the far side toward the near. */
export function applyBreak(segments: Segment[], view: CadDrawingView): Segment[] {
  if (!view.break) return segments;
  const { axis, fromMm, toMm } = view.break;
  const gap = view.break.gapMm ?? 4;
  const shift = toMm - fromMm - gap;
  const index = axis === 'horizontal' ? 0 : 1;
  const out: Segment[] = [];
  for (const segment of segments) {
    const lo = Math.min(segment.a[index], segment.b[index]);
    const hi = Math.max(segment.a[index], segment.b[index]);
    const pieces: Segment[] = [];
    if (lo < fromMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [-1e9, -1e9], [fromMm, 1e9])
          : clipSegmentToRect(segment, [-1e9, -1e9], [1e9, fromMm]);
      if (clipped) pieces.push(clipped);
    }
    if (hi > toMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [toMm, -1e9], [1e9, 1e9])
          : clipSegmentToRect(segment, [-1e9, toMm], [1e9, 1e9]);
      if (clipped) {
        const shifted: Segment = {
          ...clipped,
          a: [...clipped.a] as Vec2,
          b: [...clipped.b] as Vec2,
        };
        shifted.a[index] -= shift;
        shifted.b[index] -= shift;
        pieces.push(shifted);
      }
    }
    out.push(...pieces);
  }
  return out;
}
