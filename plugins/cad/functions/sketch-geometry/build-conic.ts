import type { CadSketchEntity } from '../../cad-types';
import { buildLineChain } from './build-line-chain';
import type { SketchPoint } from './part-01';

/** Conic curve a→c with shoulder point b and rho (0..1), sampled. */
export function buildConic(
  a: SketchPoint,
  shoulder: SketchPoint,
  c: SketchPoint,
  rho = 0.5,
  segments = 16,
): CadSketchEntity[] {
  const w = Math.min(0.99, Math.max(0.01, rho)) / (1 - Math.min(0.99, Math.max(0.01, rho)));
  const pts: SketchPoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const b0 = (1 - t) * (1 - t);
    const b1 = 2 * w * t * (1 - t);
    const b2 = t * t;
    const denom = b0 + b1 + b2;
    pts.push([
      (b0 * a[0] + b1 * shoulder[0] + b2 * c[0]) / denom,
      (b0 * a[1] + b1 * shoulder[1] + b2 * c[1]) / denom,
    ]);
  }
  return buildLineChain(pts);
}
