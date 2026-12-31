import type { Subpath } from './model';
import { scanlineSpans } from './scanline-spans';

/** Subtract wrap-object spans (offset, optional invert) from a frame span. */
export function wrapExclusionSpans(
  frame: { x0: number; x1: number },
  wrapSubpaths: Subpath[],
  y: number,
  offset: number,
  invert = false,
): { x0: number; x1: number }[] {
  const blocked = scanlineSpans(wrapSubpaths, y).map((s) => ({
    x0: s.x0 - offset,
    x1: s.x1 + offset,
  }));
  if (invert)
    return blocked
      .map((s) => ({ x0: Math.max(frame.x0, s.x0), x1: Math.min(frame.x1, s.x1) }))
      .filter((s) => s.x1 > s.x0);
  let spans = [frame];
  for (const b of blocked) {
    spans = spans.flatMap((s) => {
      if (b.x1 <= s.x0 || b.x0 >= s.x1) return [s];
      const out: { x0: number; x1: number }[] = [];
      if (b.x0 > s.x0) out.push({ x0: s.x0, x1: b.x0 });
      if (b.x1 < s.x1) out.push({ x0: b.x1, x1: s.x1 });
      return out;
    });
  }
  return spans.filter((s) => s.x1 - s.x0 > 4);
}
