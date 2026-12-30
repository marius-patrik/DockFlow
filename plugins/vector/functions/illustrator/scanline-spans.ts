import { flattenSubpath, type Subpath } from './model';

/** Horizontal span(s) of a closed shape at height y (scanline, even-odd). */
export function scanlineSpans(subpaths: Subpath[], y: number): { x0: number; x1: number }[] {
  const xs: number[] = [];
  for (const sp of subpaths) {
    const raw = flattenSubpath(sp, 32);
    const pts = raw.filter((pt, i) => {
      const prevPt = raw[i - 1];
      return i === 0 || !prevPt || pt.x !== prevPt.x || pt.y !== prevPt.y;
    });
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a === undefined || b === undefined) continue;
      if (a.y === b.y) continue;
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
  }
  xs.sort((p, q) => p - q);
  const spans: { x0: number; x1: number }[] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const x0 = xs[i] ?? 0;
    spans.push({ x0, x1: xs[i + 1] ?? x0 });
  }
  return spans;
}
