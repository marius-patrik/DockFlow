import { fitAnchors } from './fit-anchors';
import { flattenSubpath, type Subpath } from './model';
import { simplifyPolyline } from './simplify-polyline';

/**
 * Simplify path: flatten, RDP at the precision tolerance, refit smooth
 * anchors (Catmull-Rom handles) unless straight lines are requested.
 */
export function simplifySubpaths(
  subpaths: Subpath[],
  precision: number,
  straightLines = false,
): Subpath[] {
  const tolerance = Math.max(0.05, (100 - Math.min(100, Math.max(0, precision))) * 0.08);
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    const flatFirst = flat[0];
    const simplified = simplifyPolyline(
      sp.closed && flatFirst ? [...flat, flatFirst] : flat,
      tolerance,
    );
    const pts = sp.closed ? simplified.slice(0, -1) : simplified;
    if (pts.length < 2) return sp;
    return { closed: sp.closed, anchors: fitAnchors(pts, sp.closed, straightLines) };
  });
}
