import { arrowheadPolygon } from './arrowhead-polygon';
import { flattenSubpath } from './flatten-subpath';
import type { StrokeStyle, Subpath } from './model';
import type { StrokeBounds } from './stroke-system';

/**
 * Preview bounds: path bounds grown by everything the stroke paints —
 * weight (align-aware), miter spikes capped by miterLimit, caps,
 * arrowheads, width-profile maximum and brush width override.
 */
export function strokePreviewBounds(
  subpaths: Subpath[],
  style: StrokeStyle,
  brushWidth?: number | undefined,
): StrokeBounds | null {
  const all = subpaths.flatMap((sub) => flattenSubpath(sub));
  if (all.length === 0) return null;
  let minX = Math.min(...all.map((p) => p.x));
  let minY = Math.min(...all.map((p) => p.y));
  let maxX = Math.max(...all.map((p) => p.x));
  let maxY = Math.max(...all.map((p) => p.y));
  const profileMax = Math.max(0, ...(style.widthPoints ?? []).map((p) => p.width));
  const effective = Math.max(style.weight, profileMax, brushWidth ?? 0);
  const outward =
    style.align === 'inside' ? 0 : style.align === 'outside' ? effective : effective / 2;
  let grow = outward;
  if (style.join === 'miter')
    grow = Math.max(grow, Math.min(outward * style.miterLimit, outward * 4));
  if (style.cap !== 'butt') grow = Math.max(grow, outward + effective / 2);
  minX -= grow;
  minY -= grow;
  maxX += grow;
  maxY += grow;
  for (const sub of subpaths) {
    const pts = flattenSubpath(sub);
    if (pts.length < 2 || sub.closed) continue;
    const first = pts[0];
    const second = pts[1];
    const last = pts[pts.length - 1];
    const beforeLast = pts[pts.length - 2];
    if (!first || !second || !last || !beforeLast) continue;
    const arrows = [
      arrowheadPolygon(first, { x: first.x - second.x, y: first.y - second.y }, style, 'start'),
      arrowheadPolygon(last, { x: last.x - beforeLast.x, y: last.y - beforeLast.y }, style, 'end'),
    ];
    for (const poly of arrows) {
      for (const p of poly) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    x: round3(minX),
    y: round3(minY),
    width: round3(maxX - minX),
    height: round3(maxY - minY),
  };
}
