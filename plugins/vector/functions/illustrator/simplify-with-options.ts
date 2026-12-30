import type { Subpath, Vec } from './model';
import type { SimplifyOptions } from './path-operations';
import { simplifySubpaths } from './simplify-subpaths';

const anchorCount = (subpaths: Subpath[]) =>
  subpaths.reduce((sum, sp) => sum + sp.anchors.length, 0);

function turnAngle(a: Vec, b: Vec, c: Vec): number {
  const v1 = { x: b.x - a.x, y: b.y - a.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const l1 = Math.hypot(v1.x, v1.y) || 1;
  const l2 = Math.hypot(v2.x, v2.y) || 1;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Simplify with Illustrator's options: curve precision drives the RDP
 * tolerance, the angle threshold re-inserts original anchors at sharp
 * corners, straight lines drops handles, auto searches for the
 * precision that roughly halves the anchor count.
 */
export function simplifyWithOptions(
  subpaths: Subpath[],
  options: SimplifyOptions,
): { subpaths: Subpath[]; originalPoints: number; simplifiedPoints: number; precision: number } {
  const originalPoints = anchorCount(subpaths);
  const run = (precision: number) => simplifySubpaths(subpaths, precision, options.straightLines);
  let precision = options.curvePrecision;
  let result = run(precision);
  if (options.auto && originalPoints > 4) {
    let best = { precision, result, distance: Number.POSITIVE_INFINITY };
    for (let candidate = 0; candidate <= 100; candidate += 5) {
      const attempt = run(candidate);
      const distance = Math.abs(anchorCount(attempt) - originalPoints / 2);
      if (distance < best.distance) best = { precision: candidate, result: attempt, distance };
    }
    precision = best.precision;
    result = best.result;
  }
  if (options.angleThreshold > 0) {
    result = result.map((sp, index) => {
      const original = subpaths[index];
      if (!original) return sp;
      const anchors = [...sp.anchors];
      const n = original.anchors.length;
      for (let i = 0; i < n; i++) {
        const prev = original.anchors[(i - 1 + n) % n];
        const anchor = original.anchors[i];
        const next = original.anchors[(i + 1) % n];
        if (prev === undefined || anchor === undefined || next === undefined) continue;
        if (!sp.closed && (i === 0 || i === n - 1)) continue;
        if (turnAngle(prev.point, anchor.point, next.point) < options.angleThreshold) continue;
        if (
          anchors.some(
            (a) => Math.hypot(a.point.x - anchor.point.x, a.point.y - anchor.point.y) < 0.01,
          )
        ) {
          continue;
        }
        // Insert in path order: after the nearest preceding kept anchor.
        let insertAt = anchors.length;
        let bestDistance = Number.POSITIVE_INFINITY;
        anchors.forEach((a, j) => {
          const d = Math.hypot(a.point.x - prev.point.x, a.point.y - prev.point.y);
          if (d < bestDistance) {
            bestDistance = d;
            insertAt = j + 1;
          }
        });
        anchors.splice(insertAt, 0, { ...anchor });
      }
      return { ...sp, anchors };
    });
  }
  return {
    subpaths: result,
    originalPoints,
    simplifiedPoints: anchorCount(result),
    precision,
  };
}
