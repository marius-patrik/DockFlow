import { fitAnchors } from '../fit-anchors';
import { flattenSubpath, type Subpath, type Vec } from '../model';
import { simplifyPolyline } from '../simplify-polyline';
import { defaultDrawingOptions } from './default-drawing-options';
import { distanceToStroke } from './distance-to-stroke';
import type { DrawingOptions } from './drawing-types';
import { lerp } from './lerp';
import { normalizeDrawingOptions } from './normalize-drawing-options';
import { simplifyClosedRing } from './simplify-closed-ring';

/**
 * Smooth tool: anchors under the brush relax toward their neighbours;
 * fidelity controls passes, precision the residual simplification.
 */
export function smoothSubpaths(
  subpaths: Subpath[],
  stroke: Vec[],
  radius: number,
  options: Partial<DrawingOptions> = {},
): Subpath[] {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const passes = 1 + Math.round(opts.smoothFidelity / 25);
  return subpaths.map((sp) => {
    let anchors = sp.anchors.map((a) => ({ ...a }));
    for (let pass = 0; pass < passes; pass++) {
      const n = anchors.length;
      anchors = anchors.map((a, i) => {
        if (distanceToStroke(a.point, stroke) > radius) return a;
        const prev = anchors[(i - 1 + n) % n]?.point ?? a.point;
        const next = anchors[(i + 1) % n]?.point ?? a.point;
        if (!sp.closed && (i === 0 || i === n - 1)) return a;
        const target = { x: (prev.x + next.x) / 2, y: (prev.y + next.y) / 2 };
        const moved = lerp(a.point, target, 0.5);
        const delta = { x: moved.x - a.point.x, y: moved.y - a.point.y };
        const shift = (h?: Vec) => (h ? { x: h.x + delta.x, y: h.y + delta.y } : undefined);
        return { ...a, point: moved, inHandle: shift(a.inHandle), outHandle: shift(a.outHandle) };
      });
    }
    const tolerance = Math.max(0.05, ((100 - opts.smoothPrecision) / 100) * 4);
    const flat = flattenSubpath({ closed: sp.closed, anchors }, 16);
    const pts = sp.closed ? simplifyClosedRing(flat, tolerance) : simplifyPolyline(flat, tolerance);
    if (pts.length < 2) return sp;
    // Keep original anchors when simplification would not reduce count.
    if (pts.length >= anchors.length) return { closed: sp.closed, anchors };
    return { closed: sp.closed, anchors: fitAnchors(pts, sp.closed) };
  });
}
