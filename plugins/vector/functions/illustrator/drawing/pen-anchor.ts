import type { Anchor } from '../model';
import type { PenAnchorInput } from './drawing-types';

/** One pen anchor from a click (corner) or click-drag (smooth). */
export function penAnchor(input: PenAnchorInput): Anchor {
  const h = input.handle;
  if (!h || Math.hypot(h.x, h.y) < 1) return { point: input.point };
  const out = { x: input.point.x + h.x, y: input.point.y + h.y };
  if (input.breakHandles) return { point: input.point, outHandle: out };
  return {
    point: input.point,
    smooth: true,
    inHandle: { x: input.point.x - h.x, y: input.point.y - h.y },
    outHandle: out,
  };
}
